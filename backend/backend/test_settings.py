"""Isolated test settings for manage.py test --settings=backend.test_settings."""
import os
import secrets

for key in ('SECRET_KEY', 'ID_PROJECTS_SECRET', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'DB_SSLROOTCERT'):
    os.environ[key] = secrets.token_hex(32)
os.environ['DB_HOST'] = 'localhost'

from .settings import *  # noqa: E402,F403

DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}}
ALLOWED_HOSTS = ['testserver', 'projects.innoprog.ru']
