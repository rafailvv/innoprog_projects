"""Browser sessions issued only after a confidential INNOPROG ID code exchange."""
import base64
import hashlib
import re
import secrets
import time
from urllib.parse import urlencode

import jwt
import requests
from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.http import HttpResponseRedirect
from django.middleware.csrf import rotate_token
from django.views.decorators.http import require_GET
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import APIException, AuthenticationFailed

from .models import User

ISSUER = 'https://id.innoprog.ru'
CLIENT = 'projects'
CALLBACK = 'https://projects.innoprog.ru/api/lite/auth/id/callback'
VERIFIED_METHODS = {
    'password', 'sms_login', 'sms_password_reset', 'registration',
    'telegram_wiki_login', 'messenger_login', 'messenger_password_reset',
}


def private_responses(get_response):
    def respond(request):
        response = get_response(request)
        response['Cache-Control'] = 'private, no-store'
        return response
    return respond


def encode(data):
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode('ascii')


@require_GET
def start(request):
    state, nonce, verifier = (secrets.token_urlsafe(32) for _ in range(3))
    request.session.flush()
    request.session['id_flow'] = {
        'state': state, 'nonce': nonce, 'verifier': verifier, 'created': int(time.time()),
    }
    query = urlencode({
        'client_id': CLIENT, 'scope': 'openid', 'response_type': 'code',
        'redirect_uri': CALLBACK, 'state': state, 'nonce': nonce,
        'code_challenge': encode(hashlib.sha256(verifier.encode()).digest()),
        'code_challenge_method': 'S256',
    })
    return HttpResponseRedirect(ISSUER + '/auth?' + query)


def provider(path, data=None):
    options = dict(allow_redirects=False, timeout=(3, 6))
    if data is None:
        response = requests.get(ISSUER + path, **options)
    else:
        response = requests.post(ISSUER + path, data=data,
                                 auth=(CLIENT, settings.ID_PROJECTS_SECRET), **options)
    if response.status_code != 200:
        raise requests.RequestException('ID unavailable')
    result = response.json()
    if not isinstance(result, dict):
        raise ValueError('Invalid response')
    return result


def active(access, sub):
    result = provider('/token/introspection', {'token': access})
    return (result.get('active') is True and result.get('sub') == sub
            and result.get('client_id') == CLIENT and result.get('iss') == ISSUER
            and result.get('scope') == 'openid' and result.get('token_type') == 'Bearer'
            and type(result.get('exp')) is int and result['exp'] > time.time())


def exchange(code, flow):
    tokens = provider('/token', {
        'grant_type': 'authorization_code', 'redirect_uri': CALLBACK,
        'code': code, 'code_verifier': flow['verifier'],
    })
    access = tokens['access_token']
    token = tokens['id_token']
    if (tokens['token_type'] != 'Bearer' or tokens['scope'] != 'openid'
            or not isinstance(access, str) or not access or not isinstance(token, str)):
        raise ValueError('Invalid grant')
    header = jwt.get_unverified_header(token)
    if header['alg'] != 'RS256' or not isinstance(header['kid'], str) or not header['kid']:
        raise ValueError('Invalid header')
    key, = [item for item in provider('/jwks')['keys']
            if isinstance(item, dict) and item.get('kid') == header['kid']
            and item.get('kty') == 'RSA' and item.get('alg') == 'RS256'
            and item.get('use', 'sig') == 'sig']
    public = jwt.PyJWK.from_dict(key).key
    if public.key_size < 2048:
        raise ValueError('Invalid key')
    claims = jwt.decode(token, public, algorithms=['RS256'], issuer=ISSUER, audience=CLIENT,
                        options={'strict_aud': True,
                                 'require': ['sub', 'exp', 'iat', 'sid', 'amr', 'nonce']})
    sub = claims['sub']
    methods = claims['amr']
    if (claims.get('azp', CLIENT) != CLIENT or claims['nonce'] != flow['nonce']
            or type(claims['iat']) is not int or type(claims['exp']) is not int
            or not 0 < claims['exp'] - claims['iat'] <= 300
            or not isinstance(claims['sid'], str) or not claims['sid']
            or not re.fullmatch(r'-?[1-9][0-9]{0,18}', sub)
            or not isinstance(methods, list) or len(methods) != 1
            or methods[0] not in VERIFIED_METHODS):
        raise ValueError('Unverified subject')
    if 'at_hash' in claims and claims['at_hash'] != encode(hashlib.sha256(access.encode()).digest()[:16]):
        raise ValueError('Access token mismatch')
    if not active(access, sub):
        raise ValueError('Inactive identity')
    return sub, access


@require_GET
def callback(request):
    flow = request.session.pop('id_flow', None)
    failed = HttpResponseRedirect('/login?id=failed')
    state = request.GET.get('state', '')
    code = request.GET.get('code', '')
    if (not flow or not 0 <= time.time() - flow['created'] <= 900
            or not secrets.compare_digest(state.encode(), flow['state'].encode())
            or not code or len(code) > 1024 or 'error' in request.GET
            or request.GET.get('iss', ISSUER) != ISSUER
            or any(len(values) != 1 for _, values in request.GET.lists())):
        return failed
    try:
        sub, access = exchange(code, flow)
    except (requests.RequestException, jwt.PyJWTError, ValueError, KeyError, TypeError, OverflowError):
        return failed
    user, _ = User.objects.get_or_create(platform_sub=sub, defaults={
        'username': 'student-' + secrets.token_hex(12),
        'first_name': 'Участник',
        'password': make_password(None),
    })
    if not user.is_active:
        return failed
    request.session.flush()
    request.session['platform_sub'] = sub
    request.session['access'] = access
    rotate_token(request)
    return HttpResponseRedirect('/projects')


class IDUnavailable(APIException):
    status_code = 503
    default_detail = 'Сервис входа временно недоступен.'


class IDSession(SessionAuthentication):
    def authenticate_header(self, request):
        return 'Session'

    def authenticate(self, request):
        sub = request.session.get('platform_sub')
        access = request.session.get('access')
        if not sub or not access:
            return None
        self.enforce_csrf(request)
        try:
            verified = active(access, sub)
        except (requests.RequestException, ValueError):
            raise IDUnavailable() from None
        user = User.objects.filter(platform_sub=sub, is_active=True).first() if verified else None
        if not user:
            request.session.flush()
            raise AuthenticationFailed('Сессия завершена.')
        return user, None
