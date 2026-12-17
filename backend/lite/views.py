import hashlib

from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Exists, OuterRef, Q, Value
from django.db.models.functions import Concat
from django.http import FileResponse, Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_POST
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .editing import is_editor, readable, require_editor
from .models import Checkpoint, Company, Feedback, Project, ProjectExample, Submission
from .serializers import (CheckpointSerializer, CompanySerializer, FeedbackSerializer,
                          ProfileSerializer, ProjectExampleSerializer, ProjectSerializer, SubmissionSerializer)


@ensure_csrf_cookie
@api_view(['GET'])
def profile(request):
    data = ProfileSerializer(request.user).data
    data['can_manage_projects'] = is_editor(request.user)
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
    items = Company.objects.all()
    if not is_editor(request.user):
        items = items.filter(pk__in=readable(request.user).values('company_id'))
    if id is not None:
        return Response(CompanySerializer(get_object_or_404(items, pk=id)).data)
    return Response(CompanySerializer(items.order_by("name"), many=True).data)


def finished(user):
    return Checkpoint.objects.filter(Q(submission__feedback__user__teacher=True) | Q(submission__feedback__editor_review=True),
                                     submission__user=user,
                                     submission__feedback__grade__gte=4)


@api_view(['GET'])
def catalog(request, category):
    if category in ('draft', 'archived'):
        require_editor(request.user)
        projects = Project.objects.filter(status=category)
    elif category in ('in-progress', 'done'):
        projects = readable(request.user).exclude(status='draft')
    else:
        projects = Project.objects.filter(status='published')
    projects = projects.select_related('company')
    if category == 'done':
        steps = Checkpoint.objects.filter(project=OuterRef('pk'))
        projects = projects.filter(Exists(steps), ~Exists(steps.exclude(pk__in=finished(request.user))))
    elif category == 'in-progress':
        projects = projects.filter(pk__in=request.user.projects.all())
    elif category == 'hot':
        projects = projects.exclude(checkpoint__submission__user=request.user)
    elif category not in ('all', 'draft', 'archived'):
        raise Http404
    projects = projects.annotate(member_count=Count('users')).order_by('-id')
    return Response(ProjectSerializer(projects, many=True).data)


@api_view(['GET'])
def project(request, id):
    item = get_object_or_404(readable(request.user).select_related('company'), pk=id)
    data = ProjectSerializer(item).data
    examples = ProjectExample.objects.filter(checkpoint__project=item).order_by(
        'checkpoint__position', 'checkpoint_id', 'pk')
    data['examples'] = ProjectExampleSerializer(examples, many=True).data
    data['in_progress'] = request.user.projects.filter(pk=id).exists()
    return Response(data)


@api_view(['POST', 'DELETE'])
def execution(request, id):
    item = get_object_or_404(Project, pk=id, status='published')
    if request.method == 'DELETE':
        request.user.projects.remove(item)
        return Response(status=204)
    request.user.projects.add(item)
    return Response(ProjectSerializer(request.user.projects.filter(status='published'), many=True).data, status=201)


@api_view(['GET'])
def checkpoints(request, id):
    item = get_object_or_404(readable(request.user).select_related('company').annotate(member_count=Count('users')), pk=id)
    current = Submission.objects.filter(checkpoint=OuterRef('pk'), user=request.user, is_visible=True)
    steps = item.checkpoint_set.annotate(
        submitted=Exists(current),
        needs_revision=Exists(current.filter(
            Q(feedback__editor_review=True) | Q(feedback__user__teacher=True), feedback__grade__lt=4
        )) & ~Exists(finished(request.user).filter(pk=OuterRef('pk'))),
        is_done=Exists(finished(request.user).filter(pk=OuterRef('pk')))
    ).order_by('position', 'pk')
    response = Response(CheckpointSerializer(steps, many=True).data)
    response['X-Project-Version'] = str(item.version)
    return response


def accessible(user):
    # Private submissions are owner-only. Peers see approved work and public examples.
    official = Q(feedback__user__teacher=True) | Q(feedback__editor_review=True)
    items = Submission.objects.select_related('user', 'checkpoint__project__company').annotate(
        approvals=Count('feedback', filter=official & Q(feedback__grade__gte=4)),
        reviewed=Count('feedback', filter=official),
        reviewed_by_me=Exists(Feedback.objects.filter(submission=OuterRef('pk'), user=user)),
        review_count=Count('feedback'),
        mean_grade=Avg('feedback__grade'),
    )
    public = Q(is_visible=True)
    if not user.teacher and not is_editor(user):
        public &= Q(user__teacher=True) | Q(approvals__gte=2)
    return items.filter(Q(user=user) | public, checkpoint__project__in=readable(user))


def save_submission(serializer, **values):
    serializer.is_valid(raise_exception=True)
    try:
        with transaction.atomic():
            item = serializer.save(**values)
    except IntegrityError:
        return Response({'error': 'Активное решение уже существует.'}, status=409)
    return Response(SubmissionSerializer(item).data, status=201 if values else 200)


@api_view(['GET', 'POST', 'PUT', 'DELETE'])
@transaction.atomic
def submissions(request, id):
    if request.method == 'GET':
        point = get_object_or_404(Checkpoint, pk=id, project__in=readable(request.user))
        rows = list(accessible(request.user).filter(checkpoint=point).order_by('-date_time', '-pk'))
        if rows:
            members = point.project.users.count()
            for row in rows:
                row.checkpoint.project.member_count = members
        return Response({
            'user_submissions': SubmissionSerializer([s for s in rows if s.user_id == request.user.pk], many=True).data,
            'other_submissions': SubmissionSerializer([s for s in rows if s.user_id != request.user.pk], many=True).data,
        })
    if request.method == 'POST':
        point = get_object_or_404(Checkpoint.objects.select_for_update(), pk=id, project__status="published")
        serializer = SubmissionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        previous = request.data.get('replaces')
        if previous is not None:
            current = Submission.objects.select_for_update().filter(
                user=request.user, checkpoint=point, is_visible=True).first()
            if not current or str(current.pk) != str(previous):
                return Response({'error': 'Активная версия изменилась. Обновите список решений'}, status=409)
            current.is_visible = False
            current.save(update_fields=['is_visible'])
        result = save_submission(serializer, user=request.user, checkpoint=point, date_time=timezone.now())
        if result.status_code != 201:
            transaction.set_rollback(True)
        return result
    item = get_object_or_404(Submission.objects.select_for_update(), pk=id, user=request.user)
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


def official_reviews():
    return Feedback.objects.filter(Q(user__teacher=True) | Q(editor_review=True))


@api_view(['GET'])
def review_queue(request):
    user = request.user
    if not (user.teacher or is_editor(user)):
        raise PermissionDenied()
    params = request.query_params
    try:
        page = int(params.get('page', 1))
        project = int(params.get('project') or 0)
        if not (1 <= page <= 1000000 and 0 <= project < 2**63):
            raise ValueError
    except ValueError:
        return Response({'error': 'Проверьте параметры списка'}, status=400)

    # The same visibility boundary as the stage, without nested project data per row.
    work = Submission.objects.filter(is_visible=True, checkpoint__project__in=readable(user)).exclude(user=user)
    projects = work.order_by('checkpoint__project__name', 'checkpoint__project_id').values_list(
        'checkpoint__project_id', 'checkpoint__project__name').distinct()
    if project:
        work = work.filter(checkpoint__project_id=project)
    query = params.get('q', '').strip()[:100]
    if query:
        work = work.alias(author=Concat('user__first_name', Value(' '), 'user__last_name'))
        for term in query.split()[:5]:
            work = work.filter(Q(author__icontains=term) | Q(name__icontains=term) |
                               Q(checkpoint__name__icontains=term) | Q(checkpoint__project__name__icontains=term))
    reviews = official_reviews().filter(submission_id=OuterRef('pk'))
    work = work.annotate(checked=Exists(reviews))
    totals = work.aggregate(total=Count('pk'), reviewed=Count('pk', filter=Q(checked=True)))
    pending = totals['total'] - totals['reviewed']
    checked = params.get('status') == 'reviewed'
    count = totals['reviewed'] if checked else pending
    size = 20
    pages = max(1, (count + size - 1) // size)
    page = min(page, pages)
    order = ('-date_time', '-pk') if checked or params.get('sort') == 'new' else ('date_time', 'pk')
    rows = work.filter(checked=checked).annotate(
        my_grade=Feedback.objects.filter(submission_id=OuterRef('pk'), user=user).values('grade')[:1],
        passed=Exists(reviews.filter(grade__gte=4)),
    ).select_related('user', 'checkpoint__project').only(
        'name', 'date_time', 'file', 'github', 'user__first_name', 'user__last_name',
        'checkpoint__name', 'checkpoint__project__name'
    ).order_by(*order)[(page-1)*size:page*size]
    return Response({
        'pending': pending, 'reviewed': totals['reviewed'], 'page': page, 'pages': pages,
        'projects': list(projects),
        'items': [{
            'id': row.pk, 'name': row.name, 'date_time': row.date_time,
            'author': row.user.get_full_name() or 'Участник',
            'project': row.checkpoint.project.name, 'step': row.checkpoint.name,
            'my_grade': row.my_grade, 'passed': row.passed,
            'has_file': bool(row.file), 'has_link': bool(row.github)
        } for row in rows]
    })


@api_view(['GET', 'POST', 'PUT', 'DELETE'])
@transaction.atomic
def feedback(request, id):
    queued = request.query_params.get('detail') == 'queue'
    if queued and not (request.user.teacher or is_editor(request.user)):
        raise PermissionDenied()
    if request.method == 'POST':
        # Serialize first reviews with visibility changes and replacement submissions.
        get_object_or_404(Submission.objects.select_for_update(), pk=id, is_visible=True)
    if request.method in ('GET', 'POST'):
        item = get_object_or_404(accessible(request.user), pk=id)
        if queued and (not item.is_visible or item.user_id == request.user.pk):
            raise PermissionDenied()
        if request.method == 'GET':
            rows = list(item.feedback_set.select_related('user').order_by('-date_time'))
            item.checkpoint.project.member_count = item.checkpoint.project.users.count()
            if queued or request.query_params.get('detail') == 'mine':
                if not queued and item.user_id != request.user.pk:
                    raise Http404
                reviews = FeedbackSerializer(rows, many=True)
                reviews.child.fields.pop('submission')
                return Response({'submission': SubmissionSerializer(item).data, 'feedback': reviews.data})
            for row in rows:
                row.submission = item
            return Response(FeedbackSerializer(rows, many=True).data)
        if item.user_id == request.user.pk:
            raise PermissionDenied()
        if queued and official_reviews().filter(submission=item).exists():
            return Response({'error': 'Решение уже проверено'}, status=409)
        serializer = FeedbackSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                serializer.save(user=request.user, submission=item, date_time=timezone.now(),
                                editor_review=is_editor(request.user))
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
        field = get_object_or_404(readable(request.user), file=name).file
    elif name.startswith('examples/'):
        field = get_object_or_404(ProjectExample, image=name, checkpoint__project__in=readable(request.user)).image
    elif name.startswith('covers/'):
        field = get_object_or_404(readable(request.user), cover=name).cover
    elif name.startswith('companies/'):
        companies = Company.objects.all()
        if not is_editor(request.user):
            companies = companies.filter(pk__in=readable(request.user).values('company_id'))
        field = get_object_or_404(companies, logo=name).logo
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
