from django.urls import path
from . import editing, identity, views

urlpatterns = [
    path('auth/id/start', identity.start),
    path('auth/id/callback', identity.callback),
    path('profile/', views.profile),
    path('logout/', views.logout),
    path('catalog/companies/', editing.company_write),
    path('catalog/companies/<int:id>/', editing.company_write),
    path('catalog/projects/', editing.project_write),
    path('catalog/projects/<int:id>/', editing.project_write),
    path('company/', views.companies),
    path('company/<int:id>/', views.companies),
    path('project/<int:id>/', views.project),
    path('project/execution/<int:id>/', views.execution),
    path('project/<str:category>/', views.catalog),
    path('checkpoint/<int:id>/', views.checkpoints),
    path('submission/<int:id>/', views.submissions),
    path('submission/close/<int:id>/', views.visibility, {'visible': False}),
    path('submission/open/<int:id>/', views.visibility, {'visible': True}),
    path('reviews/', views.review_queue),
    path('feedback/like/<int:id>/', views.vote, {'field': 'like'}),
    path('feedback/dislike/<int:id>/', views.vote, {'field': 'dislike'}),
    path('feedback/<int:id>/', views.feedback),
    path('media/<path:name>', views.media),
]
