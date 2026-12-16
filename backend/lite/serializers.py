from django.db.models import Avg
from rest_framework import serializers

from .models import Project, User, Checkpoint, Submission, Feedback, Company, ProjectExample


class ProfileSerializer(serializers.ModelSerializer):
    rate = serializers.ReadOnlyField(source='positive_feedback_rate')
    average_grade = serializers.ReadOnlyField(source='average_feedback_score')

    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email', 'phone', 'github',
                  'telegram_username', 'telegram_id', 'teacher', 'position', 'photo_fase',
                  'rate', 'average_grade']
        read_only_fields = fields


class AuthorSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'teacher', 'position', 'photo_fase']
        read_only_fields = fields


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = '__all__'


class ProjectSerializer(serializers.ModelSerializer):
    company = CompanySerializer(read_only=True)
    users_in_progress = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = '__all__'

    def get_users_in_progress(self, obj):
        return obj.member_count if hasattr(obj, 'member_count') else obj.users.count()


class ProjectExampleSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectExample
        fields = ['id', 'checkpoint', 'image', 'heading', 'explanation', 'question', 'answer', 'primary']
        read_only_fields = fields


class CheckpointSerializer(serializers.ModelSerializer):
    project = ProjectSerializer(read_only=True)
    is_done = serializers.BooleanField(read_only=True, default=False)

    class Meta:
        model = Checkpoint
        fields = '__all__'


class SubmissionSerializer(serializers.ModelSerializer):
    user = AuthorSerializer(read_only=True)
    checkpoint = CheckpointSerializer(read_only=True)
    accepted = serializers.SerializerMethodField()
    avg_grade = serializers.SerializerMethodField()

    class Meta:
        model = Submission
        fields = '__all__'
        read_only_fields = ['date_time', 'is_visible']

    def get_accepted(self, obj):
        return getattr(obj, 'approvals', 0) >= 2

    def get_avg_grade(self, obj):
        if hasattr(obj, 'mean_grade'):
            return obj.mean_grade or 0
        return obj.feedback_set.aggregate(score=Avg('grade'))['score'] or 0

    def validate(self, attrs):
        if not attrs.get('github') and not attrs.get('file'):
            raise serializers.ValidationError('Укажите ссылку или загрузите файл.')
        return attrs


class FeedbackSerializer(serializers.ModelSerializer):
    user = AuthorSerializer(read_only=True)
    submission = SubmissionSerializer(read_only=True)

    class Meta:
        model = Feedback
        fields = '__all__'
        read_only_fields = ['date_time', 'like', 'dislike', 'editor_review']
