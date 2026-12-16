"""Catalog writes use verified ID subjects, never a client-supplied role."""
import json
from uuid import uuid4

from django.core.exceptions import ValidationError as ImageError
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from .models import CatalogEditor, Checkpoint, Company, Project, ProjectDifficulty
from .serializers import CompanySerializer, ProjectSerializer


def is_editor(user):
    return CatalogEditor.objects.filter(pk=user.platform_sub).exists()


def require_editor(user):
    if not is_editor(user):
        raise PermissionDenied()


def readable(user):
    projects = Project.objects.all()
    if is_editor(user):
        return projects
    # Archived work remains accessible to its participants, including former members.
    involved = Q(users=user) | Q(checkpoint__submission__user=user)
    return projects.filter(Q(status='published') | Q(status='archived', pk__in=projects.filter(involved)))


class StageInput(serializers.Serializer):
    id = serializers.IntegerField(min_value=1, required=False)
    name = serializers.CharField(max_length=30)
    description = serializers.CharField(max_length=1000, allow_blank=True, default='')
    points = serializers.IntegerField(min_value=1, max_value=100, default=10)


class ProjectInput(serializers.Serializer):
    version = serializers.IntegerField(required=False)
    status = serializers.ChoiceField(choices=['draft', 'published', 'archived'])
    name = serializers.CharField(max_length=100)
    company = serializers.PrimaryKeyRelatedField(queryset=Company.objects.all())
    difficulty = serializers.ChoiceField(choices=ProjectDifficulty.choices)
    description = serializers.CharField(max_length=1000, allow_blank=True)
    code_structure = serializers.CharField(max_length=1000, allow_blank=True, default='')
    assessment_criteria = serializers.CharField(max_length=1000, allow_blank=True, default='')
    stages = StageInput(many=True, max_length=50)
    remove_cover = serializers.BooleanField(default=False)
    remove_file = serializers.BooleanField(default=False)

    def validate(self, data):
        if data['status'] == 'published':
            if not data['description'] or not data['stages']:
                raise ValidationError('Для публикации добавьте описание и хотя бы один этап.')
        return data


class CompanyInput(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    description = serializers.CharField(max_length=1000, allow_blank=True, default='')
    url = serializers.URLField(max_length=300, allow_blank=True, default='')
    remove_logo = serializers.BooleanField(default=False)

    def validate_url(self, url):
        if url and not url.startswith(('https://', 'http://')):
            raise ValidationError('Укажите ссылку с https:// или http://.')
        return url


def payload(request, schema):
    raw = request.data.get('payload')
    try:
        data = json.loads(raw) if isinstance(raw, str) else request.data
    except ValueError:
        raise ValidationError('Не удалось прочитать данные.')
    serializer = schema(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


def upload(request, key):
    value = request.FILES.get(key)
    if not value:
        return None
    if sum(f.size for f in request.FILES.values()) > 9 * 1024 * 1024:
        raise ValidationError('Общий размер файлов не должен превышать 9 МБ.')
    if key != 'file':
        try:
            image = serializers.ImageField().run_validation(value).image
        except ImageError:
            raise ValidationError('Не удалось открыть изображение. Проверьте файл.')
        ext = {'JPEG': 'jpg', 'PNG': 'png', 'WEBP': 'webp'}.get(image.format)
        if not ext or image.width * image.height > 16000000:
            raise ValidationError('Выберите PNG, JPEG или WebP до 16 мегапикселей.')
    else:
        ext = value.name.rsplit('.', 1)[-1].lower()
        if ext not in ('pdf', 'zip', 'txt', 'docx', 'xlsx', 'csv'):
            raise ValidationError('Выберите PDF, ZIP, TXT, DOCX, XLSX или CSV.')
    value.name = f'{uuid4().hex}.{ext}'
    return value


@api_view(['POST'])
@transaction.atomic
def company_write(request, id=None):
    require_editor(request.user)
    data = payload(request, CompanyInput)
    company = get_object_or_404(Company.objects.select_for_update(), pk=id) if id else Company()
    if data.pop('remove_logo'):
        company.logo = ''
    for key, value in data.items():
        setattr(company, key, value)
    logo = upload(request, 'logo')
    if logo:
        company.logo = logo
    company.save()
    return Response(CompanySerializer(company).data, status=200 if id else 201)


@api_view(['POST'])
@transaction.atomic
def project_write(request, id=None):
    require_editor(request.user)
    data = payload(request, ProjectInput)
    item = get_object_or_404(Project.objects.select_for_update(), pk=id) if id else Project(price=0)
    version = data.pop('version', None)
    if id and version != item.version:
        return Response({'error': 'Проект уже изменён. Обновите страницу перед сохранением.'}, status=409)
    if data['status'] == 'archived' and (not id or item.status == 'draft'):
        raise ValidationError('В архив можно перенести только опубликованный проект.')
    if id and item.status != 'draft' and data['status'] == 'draft':
        raise ValidationError('Чтобы скрыть проект из каталога, перенесите его в архив.')

    stages = data.pop('stages')
    existing = {s.pk: s for s in item.checkpoint_set.select_for_update()} if id else {}
    ids = [row['id'] for row in stages if 'id' in row]
    if len(set(ids)) != len(ids) or set(ids) - existing.keys():
        raise ValidationError('Проверьте список этапов.')
    removed = existing.keys() - set(ids)
    if Checkpoint.objects.filter(pk__in=removed, submission__isnull=False).exists():
        raise ValidationError('Нельзя удалить этап, на который уже отправили решение.')
    for field in ('cover', 'file'):
        if data.pop('remove_' + field):
            setattr(item, field, None)
        value = upload(request, field)
        if value:
            setattr(item, field, value)
    for key, value in data.items():
        setattr(item, key, value)
    if id:
        item.version += 1
    item.save()
    Checkpoint.objects.filter(pk__in=removed).delete()
    for position, row in enumerate(stages):
        point = existing.get(row.pop('id', None)) or Checkpoint(project=item)
        point.position = position
        for key, value in row.items():
            setattr(point, key, value)
        point.save()
    return Response(ProjectSerializer(item).data, status=200 if id else 201)
