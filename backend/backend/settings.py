"""Projects is served exclusively under https://projects.innoprog.ru."""
import os
import re
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SECRET_KEY = os.environ['SECRET_KEY']
ID_PROJECTS_SECRET = os.environ['ID_PROJECTS_SECRET']
if len(SECRET_KEY) < 50 or SECRET_KEY.startswith(('django-insecure-', 'change-this')) or SECRET_KEY == ID_PROJECTS_SECRET:
    raise RuntimeError('Invalid Django key')
if not re.fullmatch(r'[A-Za-z0-9_-]{32,256}', ID_PROJECTS_SECRET):
    raise RuntimeError('Invalid ID client configuration')

DEBUG = False
ALLOWED_HOSTS = ['projects.innoprog.ru']
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SECURE_SSL_REDIRECT = True
SECURE_REDIRECT_EXEMPT = [r'^api/health/$']
SECURE_REFERRER_POLICY = 'no-referrer'
SECURE_HSTS_SECONDS = 31536000
SESSION_COOKIE_NAME = '__Host-projects'
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = CSRF_COOKIE_SAMESITE = 'Lax'
SESSION_COOKIE_AGE = 3600
AUTH_USER_MODEL = 'lite.User'
AUTHENTICATION_BACKENDS = []
INSTALLED_APPS = ['django.contrib.auth', 'django.contrib.contenttypes',
                  'django.contrib.sessions', 'rest_framework', 'lite']
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'lite.identity.private_responses',
]
ROOT_URLCONF = 'backend.urls'
WSGI_APPLICATION = 'backend.wsgi.application'
DATABASES = {'default': {
    'ENGINE': 'django.db.backends.postgresql',
    'NAME': os.environ['DB_NAME'],
    'USER': os.environ['DB_USER'],
    'HOST': os.environ['DB_HOST'],
    'PASSWORD': os.environ['DB_PASSWORD'],
    'PORT': os.environ.get('DB_PORT', '6432'),
    'OPTIONS': {'sslmode': 'verify-full', 'sslrootcert': os.environ['DB_SSLROOTCERT'],
                'connect_timeout': 5, 'prepare_threshold': None},
    'DISABLE_SERVER_SIDE_CURSORS': True,
    'CONN_MAX_AGE': 60,
    'CONN_HEALTH_CHECKS': True,
}}
if not re.fullmatch(r'[A-Za-z0-9.-]+', DATABASES['default']['HOST']):
    raise RuntimeError('DB_HOST must be a DNS name')
LANGUAGE_CODE = 'ru'
TIME_ZONE = 'UTC'
USE_TZ = True
MEDIA_URL = '/api/lite/media/'
MEDIA_ROOT = os.environ.get('MEDIA_ROOT', BASE_DIR / 'media')
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': ['lite.identity.IDSession'],
    'DEFAULT_PERMISSION_CLASSES': ['rest_framework.permissions.IsAuthenticated'],
    'DEFAULT_RENDERER_CLASSES': ['rest_framework.renderers.JSONRenderer'],
}
