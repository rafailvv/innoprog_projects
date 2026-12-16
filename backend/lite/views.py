import hashlib

from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Exists, OuterRef, Q
from django.http import FileResponse, Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_POST
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .models import Checkpoint, Company, Feedback, Project, Submission
from .serializers import (CheckpointSerializer, CompanySerializer, FeedbackSerializer,
                          ProfileSerializer, ProjectSerializer, SubmissionSerializer)


@ensure_csrf_cookie
@api_view(['GET'])
def profile(request):
    data = ProfileSerializer(request.user).data
    # Compare with the confirmed Platform account without exposing its numeric ID.
    data['profile_key'] = hashlib.sha256(f'projects:{request.user.platform_sub}'.encode()).hexdigest()
    return Response(data)


@require_POST
def logout(request):
    # Local logout remains possible while ID is offline. Django checks CSRF.
    request.session.flush()
    return HttpResponse(status=204)


@api_view(['GET'])
def companies(request, id=None):
    if id is not None:
        return Response(CompanySerializer(get_object_or_404(Company, pk=id)).data)
    return Response(CompanySerializer(Company.objects.all(), many=True).data)


def finished(user):
    return Checkpoint.objects.filter(submission__user=user, submission__feedback__user__teacher=True,
                                     submission__feedback__grade__gte=4)


@api_view(['GET'])
def catalog(request, category):
    projects = Project.objects.select_related('company')
    if category == 'done':
        steps = Checkpoint.objects.filter(project=OuterRef('pk'))
        projects = projects.filter(Exists(steps), ~Exists(steps.exclude(pk__in=finished(request.user))))
    elif category == 'in-progress':
        projects = projects.filter(pk__in=request.user.projects.all())
    elif category == 'hot':
        projects = projects.exclude(checkpoint__submission__user=request.user)
    elif category != 'all':
        raise Http404
    projects = projects.annotate(member_count=Count('users')).order_by('-id')
    return Response(ProjectSerializer(projects, many=True).data)


@api_view(['GET'])
def project(request, id):
    item = get_object_or_404(Project.objects.select_related('company'), pk=id)
    data = ProjectSerializer(item).data
    data['in_progress'] = request.user.projects.filter(pk=id).exists()
    return Response(data)


@api_view(['POST', 'DELETE'])
def execution(request, id):
    item = get_object_or_404(Project, pk=id)
    if request.method == 'DELETE':
        request.user.projects.remove(item)
        return Response(status=204)
    request.user.projects.add(item)
    return Response(ProjectSerializer(request.user.projects.all(), many=True).data, status=201)


@api_view(['GET'])
def checkpoints(request, id):
    steps = get_object_or_404(Project, pk=id).checkpoint_set.select_related('project__company')
    steps = steps.annotate(is_done=Exists(finished(request.user).filter(pk=OuterRef('pk')))).order_by('pk')
    return Response(CheckpointSerializer(steps, many=True).data)


def accessible(user):
    # Private submissions are owner-only. Peers see approved work and public examples.
    items = Submission.objects.select_related('user', 'checkpoint__project__company').annotate(
        approvals=Count('feedback', filter=Q(feedback__user__teacher=True, feedback__grade__gte=4)),
        mean_grade=Avg('feedback__grade'),
    )
    public = Q(is_visible=True)
    if not user.teacher:
        public &= Q(user__teacher=True) | Q(approvals__gte=2)
    return items.filter(Q(user=user) | public)


def save_submission(serializer, **values):
    serializer.is_valid(raise_exception=True)
    try:
        with transaction.atomic():
            item = serializer.save(**values)
    except IntegrityError:
        return Response({'error': 'Активное решение уже существует.'}, status=409)
    return Response(SubmissionSerializer(item).data, status=201 if values else 200)


@api_view(['GET', 'POST', 'PUT', 'DELETE'])
def submissions(request, id):
    if request.method == 'GET':
        point = get_object_or_404(Checkpoint, pk=id)
        rows = list(accessible(request.user).filter(checkpoint=point).order_by('-date_time'))
        return Response({
            'user_submissions': SubmissionSerializer([s for s in rows if s.user_id == request.user.pk], many=True).data,
            'other_submissions': SubmissionSerializer([s for s in rows if s.user_id != request.user.pk], many=True).data,
        })
    if request.method == 'POST':
        point = get_object_or_404(Checkpoint, pk=id)
        return save_submission(SubmissionSerializer(data=request.data), user=request.user,
                               checkpoint=point, date_time=timezone.now())
    item = get_object_or_404(Submission, pk=id, user=request.user)
    if request.method == 'DELETE':
        item.delete()
        return Response(status=204)
    if item.feedback_set.exists():
        return Response({'error': 'У проверенной работы нельзя менять содержимое.'}, status=409)
    return save_submission(SubmissionSerializer(item, data=request.data, partial=True))


@api_view(['POST'])
def visibility(request, id, visible):
    item = get_object_or_404(Submission, pk=id, user=request.user)
    item.is_visible = visible
    try:
        with transaction.atomic():
            item.save(update_fields=['is_visible'])
    except IntegrityError:
        return Response({'error': 'Активное решение уже существует.'}, status=409)
    return Response(SubmissionSerializer(item).data, status=201)


@api_view(['GET', 'POST', 'PUT', 'DELETE'])
def feedback(request, id):
    if request.method in ('GET', 'POST'):
        item = get_object_or_404(accessible(request.user), pk=id)
        if request.method == 'GET':
            rows = item.feedback_set.select_related('user').order_by('-date_time')
            return Response(FeedbackSerializer(rows, many=True).data)
        if item.user_id == request.user.pk:
            raise PermissionDenied()
        serializer = FeedbackSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                serializer.save(user=request.user, submission=item, date_time=timezone.now())
        except IntegrityError:
            return Response({'error': 'Вы уже оставляли отзыв.'}, status=400)
        return Response(serializer.data, status=201)
    review = get_object_or_404(Feedback, pk=id, user=request.user, submission__in=accessible(request.user))
    if request.method == 'DELETE':
        review.delete()
        return Response(status=204)
    serializer = FeedbackSerializer(review, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data)


@api_view(['POST'])
@transaction.atomic
def vote(request, id, field):
    review = get_object_or_404(Feedback.objects.select_for_update(), pk=id, submission__user=request.user)
    value = request.data.get('value')
    if type(value) is not int or value not in (-1, 1):
        return Response({'error': 'Недопустимая реакция.'}, status=400)
    setattr(review, field, int(value == 1))
    review.save(update_fields=[field])
    return Response(FeedbackSerializer(review).data, status=201)


@api_view(['GET'])
def media(request, name):
    # Never resolve an arbitrary client path or serve uploaded active content inline.
    if name.startswith('file_submissions/'):
        field = get_object_or_404(accessible(request.user), file=name).file
    elif name.startswith('project_files/'):
        field = get_object_or_404(Project, file=name).file
    elif name.startswith('companies/'):
        field = get_object_or_404(Company, logo=name).logo
    elif name.startswith('avatar_logo/'):
        field = get_object_or_404(type(request.user), photo_fase=name).photo_fase
    else:
        raise Http404
    try:
        response = FileResponse(field.open('rb'), as_attachment=name.startswith(('file_submissions/', 'project_files/')))
    except FileNotFoundError:
        raise Http404 from None
    if response['Content-Type'] not in {'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'}:
        response['Content-Type'] = 'application/octet-stream'
        response['Content-Disposition'] = 'attachment'
    response['Content-Security-Policy'] = "default-src 'none'; sandbox"
    return response
