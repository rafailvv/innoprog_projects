import hashlib
import secrets
import time
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

import jwt
import requests
from cryptography.hazmat.primitives.asymmetric import rsa
from django.conf import settings
from django.test import Client, TestCase
from django.utils import timezone

from .identity import CALLBACK, CLIENT, ISSUER, encode
from .models import User, Company, Project, Checkpoint, Submission, Feedback


class ProjectsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.jwk = dict(jwt.algorithms.RSAAlgorithm.to_jwk(cls.key.public_key(), as_dict=True),
                       alg='RS256', kid='fixture', use='sig')

    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.live = True
        self.subject = '-42'
        self.access = secrets.token_urlsafe(32)
        self.claims = {}
        self.provider = patch('lite.identity.provider', side_effect=self.respond).start()
        self.addCleanup(patch.stopall)

    def respond(self, path, data=None):
        now = int(time.time())
        if path == '/jwks':
            return {'keys': [self.jwk]}
        if path == '/token/introspection':
            self.assertEqual(data, {'token': self.access})
            return dict(active=self.live, sub=self.subject, iss=ISSUER, client_id=CLIENT,
                        token_type='Bearer', scope='openid', exp=now + 3600)
        self.assertEqual(path, '/token')
        self.assertEqual(data['redirect_uri'], CALLBACK)
        self.assertEqual(data['grant_type'], 'authorization_code')
        self.assertEqual(encode(hashlib.sha256(data['code_verifier'].encode()).digest()),
                         self.query['code_challenge'][0])
        claims = dict(iss=ISSUER, aud=CLIENT, sid='sid', exp=now + 300, iat=now, sub=self.subject,
                      amr=['password'], nonce=self.query['nonce'][0], email='same@example.org')
        claims.update(self.claims)
        token = jwt.encode(claims, self.key, algorithm='RS256', headers={'kid': 'fixture'})
        return dict(id_token=token, access_token=self.access, token_type='Bearer', scope='openid')

    def get(self, path):
        return self.client.get('/api/lite/' + path, secure=True)

    def post(self, path, data=None, csrf=True):
        headers = {'HTTP_ORIGIN': 'https://testserver'}
        if csrf:
            headers['HTTP_X_CSRFTOKEN'] = self.client.cookies['csrftoken'].value
        return self.client.post('/api/lite/' + path, data or {}, content_type='application/json',
                                secure=True, **headers)

    def begin(self):
        start = self.get('auth/id/start')
        self.assertTrue(start.url.startswith(ISSUER + '/auth?'))
        self.query = parse_qs(urlparse(start.url).query)
        self.assertEqual(self.query['code_challenge_method'], ['S256'])
        self.assertEqual(self.query['client_id'], [CLIENT])
        self.assertEqual(self.query['redirect_uri'], [CALLBACK])
        return 'auth/id/callback?code=once&state=' + self.query['state'][0]

    def login(self):
        path = self.begin()
        old = self.client.cookies[settings.SESSION_COOKIE_NAME].value
        self.assertEqual(self.get(path).url, '/projects')
        cookie = self.client.cookies[settings.SESSION_COOKIE_NAME]
        self.assertTrue(cookie['secure'] and cookie['httponly'])
        self.assertNotEqual(old, cookie.value)
        self.assertEqual(self.get(path).url, '/login?id=failed')
        profile = self.get('profile/')
        self.assertEqual(profile.status_code, 200)
        import hashlib
        self.assertEqual(profile.json()['profile_key'], hashlib.sha256(f'projects:{self.subject}'.encode()).hexdigest())
        self.assertNotIn('platform_sub', profile.json())
        self.assertNotIn('password', profile.json())
        self.assertIn('csrftoken', profile.cookies)
        return User.objects.get(platform_sub=self.subject)

    def test_guest_and_legacy_routes(self):
        for path in ('registration/', 'login/', 'login/tg/', 'refresh/', 'edit/', 'edit/password/'):
            self.assertEqual(self.post(path, csrf=False).status_code, 404)
        for path in ('profile/', 'project/all/', 'company/', 'checkpoint/1/', 'submission/1/',
                     'feedback/1/', 'media/file_submissions/file.txt'):
            self.assertEqual(self.get(path).status_code, 401)
        self.assertEqual(self.client.get('/api/admin/login/', secure=True).status_code, 404)
        self.assertEqual(self.client.get('/api/health/', secure=True).status_code, 200)

    def test_only_sub_binds_user_and_roles_never_come_from_token(self):
        User.objects.create(platform_sub='42', username='existing', email='same@example.org', teacher=True)
        self.claims.update(teacher=True, is_staff=True)
        user = self.login()
        self.assertFalse(user.teacher or user.is_staff or user.has_usable_password())
        self.assertEqual(user.pk, self.login().pk)
        self.assertEqual(User.objects.count(), 2)
        self.assertEqual(self.post('project/add/').status_code, 405)
        self.assertEqual(self.post('checkpoint/1/').status_code, 405)
        self.assertEqual(self.post('logout/', csrf=False).status_code, 403)
        self.assertEqual(self.post('logout/').status_code, 204)
        self.assertEqual(self.get('profile/').status_code, 401)

    def test_invalid_claims(self):
        for invalid in [dict(amr=['id']), dict(amr=[]), dict(amr=['password', 'id']),
                        dict(iss='wrong'), dict(aud=['projects', 'chat']), dict(azp='chat'),
                        dict(exp=1), dict(nonce='wrong'), dict(sid=''), dict(sub='0'),
                        dict(at_hash='wrong')]:
            with self.subTest(invalid=invalid):
                self.claims = invalid
                self.assertEqual(self.get(self.begin()).url, '/login?id=failed')
        self.assertFalse(User.objects.exists())

    def test_state_and_bad_signature(self):
        path = self.begin()
        self.assertEqual(self.get(path + 'extra').url, '/login?id=failed')
        self.assertEqual(self.get(path).url, '/login?id=failed')
        self.provider.assert_not_called()
        self.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        self.assertEqual(self.get(self.begin()).url, '/login?id=failed')
        self.assertFalse(User.objects.exists())

    def test_revocation_and_outage(self):
        self.login()
        with patch('lite.identity.provider', side_effect=requests.Timeout):
            self.assertEqual(self.get('project/all/').status_code, 503)
        self.assertEqual(self.get('project/all/').json(), [])
        self.live = False
        self.assertEqual(self.get('profile/').status_code, 401)
        self.live = True
        self.assertEqual(self.get('profile/').status_code, 401)

    def test_project_membership_survives_reload(self):
        self.login()
        project = Project.objects.create(company=Company.objects.create(name='Demo'), name='Demo', price=0)
        detail = f'project/{project.pk}/'
        change = f'project/execution/{project.pk}/'
        self.assertFalse(self.get(detail).json()['in_progress'])
        self.assertEqual(self.post(change).status_code, 201)
        self.assertTrue(self.get(detail).json()['in_progress'])
        self.assertEqual(self.client.delete('/api/lite/' + change, secure=True,
            HTTP_ORIGIN='https://testserver', HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value).status_code, 204)
        self.assertFalse(self.get(detail).json()['in_progress'])

    def test_writes_private_work_and_feedback_permissions(self):
        owner = self.login()
        company = Company.objects.create(name='Example')
        project = Project.objects.create(company=company, name='Demo', price=0)
        step = Checkpoint.objects.create(project=project, name='Intro', points=3)
        path = f'submission/{step.pk}/'
        payload = {'github': 'https://example.org', 'name': 'Demo', 'teacher': True}
        self.assertEqual(self.post(path, payload, csrf=False).status_code, 403)
        self.assertFalse(Submission.objects.exists())
        self.assertEqual(self.post(path, payload).status_code, 201)
        work = Submission.objects.get()
        self.assertEqual(work.user, owner)
        self.assertEqual(self.post(path, payload).status_code, 409)
        self.assertEqual(len(self.get(path).json()['user_submissions']), 1)
        self.assertEqual(self.get('project/done/').json(), [])
        self.assertFalse(self.get(f'checkpoint/{project.pk}/').json()[0]['is_done'])
        self.assertEqual(self.post(f'feedback/{work.pk}/', {'grade': 5}).status_code, 403)
        self.subject = '77'
        peer = self.login()
        self.assertEqual(self.get(path).json()['other_submissions'], [])
        self.assertEqual(self.get(f'feedback/{work.pk}/').status_code, 404)
        self.assertEqual(self.post(f'submission/close/{work.pk}/').status_code, 404)
        peer.teacher = True
        peer.save()
        self.assertEqual(self.post(f'feedback/{work.pk}/', {'grade': 5, 'comment': 'OK', 'like': 9}).status_code, 201)
        review = Feedback.objects.get()
        self.assertEqual(review.like, 0)
        self.assertEqual(self.post(f'feedback/like/{review.pk}/', {'value': 1}).status_code, 404)
        self.subject = owner.platform_sub
        self.login()
        self.assertEqual(len(self.get('project/done/').json()), 1)
        self.assertTrue(self.get(f'checkpoint/{project.pk}/').json()[0]['is_done'])
        for _ in range(2):
            self.assertEqual(self.post(f'feedback/like/{review.pk}/', {'value': 1}).json()['like'], 1)
        self.assertEqual(self.post(f'submission/close/{work.pk}/').status_code, 201)
        self.subject = peer.platform_sub
        self.login()
        self.assertEqual(self.get(f'feedback/{work.pk}/').status_code, 404)

    def test_guest_cookie_uploaded_files_and_withdrawal(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings

        self.assertIn('csrftoken', self.get('profile/').cookies)
        owner = self.login()
        point = Checkpoint.objects.create(name='Files', points=1, project=Project.objects.create(
            name='Demo', price=1, company=Company.objects.create(name='Company')))
        stores = {'default': {'BACKEND': 'django.core.files.storage.InMemoryStorage'}}
        with override_settings(STORAGES=stores):
            result = self.client.post(f'/api/lite/submission/{point.pk}/', {
                'file': SimpleUploadedFile('work.html', b'<h1>demo</h1>'), 'name': 'Work',
            }, secure=True, HTTP_ORIGIN='https://testserver',
                HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value)
            self.assertEqual(result.status_code, 201)
            path = result.json()['file']
            self.assertTrue(path.startswith('/api/lite/media/file_submissions/'))
            response = self.client.get(path, secure=True)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response['Content-Type'], 'application/octet-stream')
            self.assertEqual(response['Content-Disposition'], 'attachment')
            response.close()
            self.subject = '77'
            peer = self.login()
            self.assertEqual(self.client.get(path, secure=True).status_code, 404)
            owner.teacher = True
            owner.save()
            self.assertEqual(self.client.get(path, secure=True).status_code, 200)
            work = Submission.objects.get()
            work.is_visible = False
            work.save()
            self.assertEqual(self.client.get(path, secure=True).status_code, 404)
            self.assertFalse(peer.teacher)

    def test_editor_scope_publication_archive_and_review(self):
        from .models import CatalogEditor
        self.claims.update(is_staff=True, can_manage_projects=True)
        editor = self.login()
        self.assertFalse(self.get('profile/').json()['can_manage_projects'])
        for endpoint in ('catalog/projects/', 'catalog/companies/'):
            self.assertEqual(self.post(endpoint, {'name': 'Fake'}).status_code, 403)
        self.assertFalse(Company.objects.exists())
        CatalogEditor.objects.create(platform_sub=editor.platform_sub)
        self.assertTrue(self.get('profile/').json()['can_manage_projects'])
        self.assertEqual(self.post('catalog/companies/', {'name': 'Demo'}, csrf=False).status_code, 403)
        company = self.post('catalog/companies/', {'name': 'Demo'}).json()
        payload = dict(name='Course', company=company['id'], status='draft', difficulty='easy',
                       description='Work', stages=[dict(name='First'), dict(name='Second')])
        response = self.post('catalog/projects/', payload)
        self.assertEqual(response.status_code, 201)
        item = response.json()
        pk = item['id']
        update = f'catalog/projects/{pk}/'
        points = self.get(f'checkpoint/{pk}/').json()
        step = points[0]['id']
        self.assertEqual(len(self.get('project/draft/').json()), 1)
        self.assertEqual(self.get('project/all/').json(), [])
        self.subject = '77'
        participant = self.login()
        self.assertEqual(self.get('project/draft/').status_code, 403)
        self.assertEqual(self.get('company/').json(), [])
        for endpoint in (f'project/{pk}/', f'checkpoint/{pk}/', f'submission/{step}/'):
            self.assertEqual(self.get(endpoint).status_code, 404)
        self.assertEqual(self.post(update, payload).status_code, 403)
        self.assertEqual(self.post(f'project/execution/{pk}/').status_code, 404)
        self.subject = editor.platform_sub
        self.login()
        payload.update(version=item['version'], status='published', stages=[])
        self.assertEqual(self.post(update, payload).status_code, 400)
        payload['stages'] = list(reversed(points))
        published = self.post(update, payload)
        self.assertEqual(published.status_code, 200)
        self.assertEqual(self.post(update, payload).status_code, 409)
        self.assertEqual(self.get(f'checkpoint/{pk}/').json()[1]['id'], step)
        self.subject = participant.platform_sub
        self.login()
        self.assertEqual(len(self.get('project/all/').json()), 1)
        self.assertEqual(self.post(f'project/execution/{pk}/').status_code, 201)
        work = self.post(f'submission/{step}/', {'name': 'Solution', 'github': 'https://example.org'}).json()
        self.subject = editor.platform_sub
        self.login()
        self.assertEqual(len(self.get(f'submission/{step}/').json()['other_submissions']), 1)
        self.assertEqual(self.post(f"feedback/{work['id']}/", {'grade': 5, 'comment': 'OK'}).status_code, 201)
        payload.update(name='Rejected', version=published.json()['version'], stages=[points[1]])
        self.assertEqual(self.post(update, payload).status_code, 400)
        self.assertEqual(Project.objects.get().name, 'Course')
        self.assertTrue(Submission.objects.filter(pk=work['id']).exists())
        payload.update(name='Course', stages=points, status='archived')
        self.assertEqual(self.post(update, payload).status_code, 200)
        self.assertEqual(len(self.get('project/archived/').json()), 1)
        self.subject = participant.platform_sub
        self.login()
        self.assertEqual(self.get('project/all/').json(), [])
        self.assertEqual(self.get('project/in-progress/').json()[0]['status'], 'archived')
        self.assertTrue(self.get(f'checkpoint/{pk}/').json()[0]['is_done'])
        self.subject = '78'
        self.login()
        self.assertEqual(self.get(f'project/{pk}/').status_code, 404)
        self.subject = editor.platform_sub
        self.login()
        CatalogEditor.objects.all().delete()
        self.assertEqual(self.post(update, payload).status_code, 403)

    def test_catalog_uploads_are_validated_and_private(self):
        import io
        import json
        import tempfile
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        from .models import CatalogEditor
        editor = self.login()
        CatalogEditor.objects.create(platform_sub=editor.platform_sub)
        company = Company.objects.create(name='Example')
        data = dict(name='Demo', company=company.pk, difficulty='easy', status='draft', description='', stages=[])

        def create(content):
            return self.client.post('/api/lite/catalog/projects/', {
                'payload': json.dumps(data), 'cover': SimpleUploadedFile('cover.png', content),
                'file': SimpleUploadedFile('demo.txt', b'Example')
            }, secure=True, HTTP_ORIGIN='https://testserver', HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value)

        with tempfile.TemporaryDirectory() as root, override_settings(MEDIA_ROOT=root):
            self.assertEqual(create(b'not an image').status_code, 400)
            self.assertFalse(Project.objects.exists())
            out = io.BytesIO()
            Image.new('RGB', (32, 32)).save(out, format='PNG')
            result = create(out.getvalue()).json()
            for field in ('cover', 'file'):
                self.assertEqual(self.client.get(result[field], secure=True).status_code, 200)
            self.subject = '99'
            self.login()
            for field in ('cover', 'file'):
                self.assertEqual(self.client.get(result[field], secure=True).status_code, 404)

    def test_examples_follow_checkpoint_order_and_project_visibility(self):
        import io
        import tempfile
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        from .models import CatalogEditor, ProjectExample

        editor = self.login()
        CatalogEditor.objects.create(platform_sub=editor.platform_sub)
        project = Project.objects.create(company=Company.objects.create(name='School'),
                                         name='Demo', price=0, status='draft')
        path = f'project/{project.pk}/'
        self.assertEqual(self.get(path).json()['examples'], [])
        last = Checkpoint.objects.create(project=project, name='Last', points=50, position=1)
        first = Checkpoint.objects.create(project=project, name='First', points=50, position=0)
        out = io.BytesIO()
        Image.new('RGB', (32, 32)).save(out, format='PNG')
        with tempfile.TemporaryDirectory() as root, override_settings(MEDIA_ROOT=root):
            for point in (last, first):
                ProjectExample.objects.create(
                    checkpoint=point, heading=point.name, explanation='Details', question='Why?',
                    answer='Because', primary=point == first,
                    image=SimpleUploadedFile('example.png', out.getvalue()))
            examples = self.get(path).json()['examples']
            self.assertEqual([x['checkpoint'] for x in examples], [first.pk, last.pk])
            self.assertEqual([x['primary'] for x in examples], [True, False])
            url = examples[0]['image']
            self.assertTrue(url.startswith('/api/lite/media/examples/'))
            self.assertEqual(self.client.get(url, secure=True)['Content-Type'], 'image/png')

            self.subject = '99'
            participant = self.login()
            self.assertEqual(self.get(path).status_code, 404)
            self.assertEqual(self.client.get(url, secure=True).status_code, 404)
            project.status = 'published'
            project.save()
            self.assertEqual(self.get(path).json()['examples'], examples)
            self.assertNotIn('examples', self.get('project/all/').json()[0])
            self.assertEqual(self.client.get(url, secure=True).status_code, 200)
            project.status = 'archived'
            project.save()
            self.assertEqual(self.client.get(url, secure=True).status_code, 404)
            project.users.add(participant)
            self.assertEqual(self.client.get(url, secure=True).status_code, 200)
            first.delete()
            self.assertEqual(self.client.get(url, secure=True).status_code, 404)

    def test_revision_and_official_status(self):
        owner = self.login()
        step = Checkpoint.objects.create(name='API', points=15, project=Project.objects.create(
            name='Demo', price=0, company=Company.objects.create(name='Company')))
        path = f'submission/{step.pk}/'
        checkpoints = f'checkpoint/{step.project_id}/'
        data = {'name': 'First', 'github': 'https://example.org'}
        old = self.post(path, data).json()['id']
        self.subject = '77'
        teacher = self.login()
        teacher.teacher = True
        teacher.save()
        self.assertEqual(self.post(f'feedback/{old}/', {'grade': 3, 'comment': 'Tests'}).status_code, 201)
        self.assertTrue(self.get(path).json()['other_submissions'][0]['reviewed_by_me'])
        self.subject = owner.platform_sub
        self.login()
        self.assertTrue(self.get(checkpoints).json()[0]['needs_revision'])
        data.update(replaces=old, name='Second')
        self.assertEqual(self.post(path, dict(data, github='invalid')).status_code, 400)
        self.assertTrue(Submission.objects.get(pk=old).is_visible)
        new = self.post(path, data).json()['id']
        self.assertEqual(self.post(path, data).status_code, 409)
        self.assertFalse(Submission.objects.get(pk=old).is_visible)
        self.assertEqual(self.get(f'feedback/{old}/').json()[0]['comment'], 'Tests')
        self.assertFalse(self.get(checkpoints).json()[0]['needs_revision'])
        self.subject = teacher.platform_sub
        self.login()
        self.assertEqual(self.get(f'feedback/{old}/').status_code, 404)
        self.assertEqual(self.post(f'feedback/{new}/', {'grade': 4, 'comment': 'OK'}).status_code, 201)
        self.subject = '88'
        self.login()
        self.assertEqual(self.get(path).json()['other_submissions'], [])
        self.subject = owner.platform_sub
        self.login()
        active = self.get(path).json()['user_submissions'][0]
        detail = self.get(f'feedback/{new}/?detail=mine').json()
        self.assertEqual(detail['submission']['id'], new)
        self.assertNotIn('submission', detail['feedback'][0])
        self.assertFalse(self.get(checkpoints).json()[0]['needs_revision'])
        self.assertTrue(active['accepted'])
        self.assertTrue(active['reviewed'])
        self.assertEqual(active['review_count'], 1)
        self.assertTrue(self.get(checkpoints).json()[0]['is_done'])

    def test_queue_access_filters_and_review_handoff(self):
        from .models import CatalogEditor
        owner = self.login()
        course = Project.objects.create(company=Company.objects.create(name='School'), name='Demo', price=0)
        step = Checkpoint.objects.create(project=course, name='Intro', points=10)
        def submit(user, name, visible=True):
            return Submission.objects.create(user=user, checkpoint=step, name=name, is_visible=visible,
                                             date_time=timezone.now(), github='https://example.org')
        work = submit(owner, 'Source')
        hidden = submit(owner, 'Hidden', False)
        path = f'feedback/{work.pk}/?detail=queue'
        self.assertEqual(self.get('reviews/').status_code, 403)
        self.assertEqual(self.get(path).status_code, 403)
        self.subject = '77'
        teacher = self.login()
        teacher.teacher = True
        teacher.save()
        submit(teacher, 'Own')
        self.assertEqual(self.get(f'feedback/{hidden.pk}/?detail=queue').status_code, 404)
        queue = self.get(f'reviews/?q=source&project={course.pk}').json()
        self.assertEqual([x['id'] for x in queue['items']], [work.pk])
        self.assertEqual(self.get('reviews/?status=pending&project=&q=&sort=old&page=1').json()['pending'], 1)
        self.assertEqual(self.get('reviews/?q=absent').json()['pending'], 0)
        self.assertEqual(self.get('reviews/?page=-1').status_code, 400)
        self.assertEqual(self.get(path).json()['submission']['id'], work.pk)
        payload = {'grade': 4, 'comment': 'Ready'}
        self.assertEqual(self.post(path, dict(payload, grade=6)).status_code, 400)
        self.assertEqual(self.post(path, payload).status_code, 201)
        self.assertEqual(self.get('reviews/').json()['pending'], 0)
        self.assertEqual(self.get('reviews/?status=reviewed').json()['items'][0]['my_grade'], 4)
        self.subject = '88'
        editor = self.login()
        CatalogEditor.objects.create(platform_sub=editor.platform_sub)
        self.assertEqual(self.get('reviews/').json()['reviewed'], 1)
        self.assertEqual(self.post(path, payload).status_code, 409)
        self.subject = owner.platform_sub
        self.login()
        self.assertEqual(self.get(f'feedback/{work.pk}/?detail=mine').json()['feedback'][0]['comment'], 'Ready')
        self.assertEqual(Feedback.objects.count(), 1)

    def test_queue_pages_and_peer_review(self):
        teacher = self.login()
        teacher.teacher = True
        teacher.save()
        course = Project.objects.create(company=Company.objects.create(name='School'), name='Demo', price=0)
        step = Checkpoint.objects.create(project=course, name='Intro', points=10)
        now = timezone.now()
        students = [User.objects.create(username=f'user{i}', platform_sub=str(i)) for i in range(21)]
        works = [Submission.objects.create(user=u, checkpoint=step, name='Demo', date_time=now,
                                            github='https://example.org', is_visible=True) for u in students]
        Feedback.objects.create(user=students[0], submission=works[-1], grade=5, comment='Nice', date_time=now)
        page = self.get('reviews/?page=2').json()
        self.assertEqual((page['pending'], page['reviewed'], page['pages']), (21, 0, 2))
        self.assertEqual([x['id'] for x in page['items']], [works[-1].pk])
        self.assertEqual(self.get('reviews/?sort=new').json()['items'][0]['id'], works[-1].pk)
        path = f'feedback/{works[-1].pk}/?detail=queue'
        self.assertEqual(self.post(path, {'grade': 3, 'comment': '  '}).status_code, 400)
        self.assertEqual(Feedback.objects.count(), 1)
        self.assertEqual(self.post(path, {'grade': 3, 'comment': 'Retry'}).status_code, 201)
        self.assertEqual(self.get('reviews/?page=2').json()['page'], 1)
        self.assertFalse(self.get('reviews/?status=reviewed').json()['items'][0]['passed'])
