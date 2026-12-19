"""Initial schema: all FastDrive V1 tables.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-19
"""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Create the full V1 schema from scratch."""
    op.create_table(
        'courses',
        sa.Column('slug', sa.String(length=100), nullable=False),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('price_paise', sa.Integer(), nullable=False),
        sa.Column('billing_note', sa.String(length=100), nullable=True),
        sa.Column('lessons_count', sa.Integer(), nullable=True),
        sa.Column('lesson_duration_minutes', sa.Integer(), nullable=False),
        sa.Column('features', sa.JSON(), nullable=False),
        sa.Column('min_age_years', sa.Integer(), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('sort_order', sa.Integer(), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False, primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_courses_slug', 'courses', ['slug'], unique=True)
    op.create_table(
        'users',
        sa.Column('email', sa.String(length=255), nullable=False),
        sa.Column('password_hash', sa.String(length=255), nullable=False),
        sa.Column('full_name', sa.String(length=255), nullable=False),
        sa.Column('role', sa.Enum('owner', 'office_staff', 'instructor', 'learner', name='role', native_enum=False), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('learner_id', sa.Uuid(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False, primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('learner_id'),
    )
    op.create_index('ix_users_email', 'users', ['email'], unique=True)
    op.create_index('ix_users_role', 'users', ['role'], unique=False)
    op.create_table(
        'enquiries',
        sa.Column('enquiry_code', sa.String(length=20), nullable=False),
        sa.Column('full_name', sa.String(length=255), nullable=False),
        sa.Column('phone_number', sa.String(length=20), nullable=False),
        sa.Column('email', sa.String(length=255), nullable=True),
        sa.Column('date_of_birth', sa.Date(), nullable=True),
        sa.Column('address', sa.Text(), nullable=True),
        sa.Column('source', sa.Enum('phone', 'walk_in', 'whatsapp', 'other', name='enquiry_source', native_enum=False), nullable=False),
        sa.Column('interested_course_id', sa.Uuid(), sa.ForeignKey('courses.id'), nullable=False),
        sa.Column('preferred_vehicle_type', sa.Enum('car', 'two_wheeler', name='vehicle_type', native_enum=False), nullable=False),
        sa.Column('pickup_location', sa.String(length=255), nullable=True),
        sa.Column('has_learner_licence', sa.Boolean(), nullable=False),
        sa.Column('preferred_contact_time', sa.String(length=100), nullable=True),
        sa.Column('additional_requirements', sa.Text(), nullable=True),
        sa.Column('status', sa.Enum('new', 'contacted', 'trial_requested', 'trial_scheduled', 'trial_completed', 'converted', 'not_interested', name='enquiry_status', native_enum=False), nullable=False),
        sa.Column('registered_by_id', sa.Uuid(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('converted_learner_id', sa.Uuid(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False, primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('converted_learner_id'),
    )
    op.create_index('ix_enquiries_full_name', 'enquiries', ['full_name'], unique=False)
    op.create_index('ix_enquiries_status', 'enquiries', ['status'], unique=False)
    op.create_index('ix_enquiries_source', 'enquiries', ['source'], unique=False)
    op.create_index('ix_enquiries_phone_number', 'enquiries', ['phone_number'], unique=False)
    op.create_index('ix_enquiries_interested_course_id', 'enquiries', ['interested_course_id'], unique=False)
    op.create_index('ix_enquiries_enquiry_code', 'enquiries', ['enquiry_code'], unique=True)
    op.create_table(
        'learners',
        sa.Column('learner_code', sa.String(length=20), nullable=False),
        sa.Column('full_name', sa.String(length=255), nullable=False),
        sa.Column('date_of_birth', sa.Date(), nullable=True),
        sa.Column('gender', sa.Enum('female', 'male', 'other', 'prefer_not_to_say', name='gender', native_enum=False), nullable=True),
        sa.Column('phone_number', sa.String(length=20), nullable=False),
        sa.Column('email', sa.String(length=255), nullable=True),
        sa.Column('address', sa.Text(), nullable=True),
        sa.Column('emergency_contact_name', sa.String(length=255), nullable=True),
        sa.Column('emergency_contact_phone', sa.String(length=20), nullable=True),
        sa.Column('preferred_vehicle_type', sa.Enum('car', 'two_wheeler', name='vehicle_type', native_enum=False), nullable=False),
        sa.Column('has_learner_licence', sa.Boolean(), nullable=False),
        sa.Column('learner_licence_number', sa.String(length=100), nullable=True),
        sa.Column('previous_experience', sa.Text(), nullable=True),
        sa.Column('pickup_location', sa.String(length=255), nullable=True),
        sa.Column('special_requirements', sa.Text(), nullable=True),
        sa.Column('registration_date', sa.Date(), nullable=False),
        sa.Column('registration_source', sa.String(length=50), nullable=True),
        sa.Column('status', sa.Enum('registered', 'awaiting_documents', 'enrollment_pending', 'active', 'on_hold', 'completed', 'cancelled', name='learner_status', native_enum=False), nullable=False),
        sa.Column('assigned_staff_id', sa.Uuid(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('enquiry_id', sa.Uuid(), sa.ForeignKey('enquiries.id', ondelete='SET NULL'), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False, primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('enquiry_id'),
    )
    op.create_index('ix_learners_full_name', 'learners', ['full_name'], unique=False)
    op.create_index('ix_learners_phone_number', 'learners', ['phone_number'], unique=False)
    op.create_index('ix_learners_learner_code', 'learners', ['learner_code'], unique=True)
    op.create_index('ix_learners_status', 'learners', ['status'], unique=False)
    op.create_table(
        'trial_lessons',
        sa.Column('trial_code', sa.String(length=20), nullable=False),
        sa.Column('enquiry_id', sa.Uuid(), sa.ForeignKey('enquiries.id', ondelete='SET NULL'), nullable=True),
        sa.Column('learner_id', sa.Uuid(), sa.ForeignKey('learners.id', ondelete='SET NULL'), nullable=True),
        sa.Column('prospect_name', sa.String(length=255), nullable=False),
        sa.Column('phone_number', sa.String(length=20), nullable=True),
        sa.Column('vehicle_type', sa.Enum('car', 'two_wheeler', name='vehicle_type', native_enum=False), nullable=False),
        sa.Column('preferred_date', sa.Date(), nullable=True),
        sa.Column('preferred_time', sa.String(length=5), nullable=True),
        sa.Column('pickup_location', sa.String(length=255), nullable=True),
        sa.Column('status', sa.Enum('requested', 'scheduled', 'completed', 'cancelled', 'no_show', name='trial_status', native_enum=False), nullable=False),
        sa.Column('staff_notes', sa.Text(), nullable=True),
        sa.Column('feedback', sa.Text(), nullable=True),
        sa.Column('learner_interest', sa.Boolean(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False, primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_trial_lessons_trial_code', 'trial_lessons', ['trial_code'], unique=True)
    op.create_index('ix_trial_lessons_enquiry_id', 'trial_lessons', ['enquiry_id'], unique=False)
    op.create_index('ix_trial_lessons_prospect_name', 'trial_lessons', ['prospect_name'], unique=False)
    op.create_index('ix_trial_lessons_learner_id', 'trial_lessons', ['learner_id'], unique=False)
    op.create_index('ix_trial_lessons_preferred_date', 'trial_lessons', ['preferred_date'], unique=False)
    op.create_index('ix_trial_lessons_status', 'trial_lessons', ['status'], unique=False)
    op.create_table(
        'enrollments',
        sa.Column('enrollment_code', sa.String(length=20), nullable=False),
        sa.Column('learner_id', sa.Uuid(), sa.ForeignKey('learners.id'), nullable=False),
        sa.Column('course_id', sa.Uuid(), sa.ForeignKey('courses.id'), nullable=False),
        sa.Column('enrollment_date', sa.Date(), nullable=False),
        sa.Column('course_price_paise', sa.Integer(), nullable=False),
        sa.Column('discount_paise', sa.Integer(), nullable=False),
        sa.Column('final_fee_paise', sa.Integer(), nullable=False),
        sa.Column('payment_status', sa.Enum('unpaid', 'partially_paid', 'paid', name='payment_status', native_enum=False), nullable=False),
        sa.Column('status', sa.Enum('draft', 'pending_documents', 'pending_signature', 'confirmed', 'cancelled', name='enrollment_status', native_enum=False), nullable=False),
        sa.Column('terms_accepted', sa.Boolean(), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False, primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_enrollments_status', 'enrollments', ['status'], unique=False)
    op.create_index('ix_enrollments_learner_id', 'enrollments', ['learner_id'], unique=False)
    op.create_index('ix_enrollments_enrollment_code', 'enrollments', ['enrollment_code'], unique=True)
    op.create_index('ix_enrollments_course_id', 'enrollments', ['course_id'], unique=False)
    op.create_index('ix_enrollments_payment_status', 'enrollments', ['payment_status'], unique=False)
    op.create_table(
        'learner_documents',
        sa.Column('learner_id', sa.Uuid(), sa.ForeignKey('learners.id'), nullable=False),
        sa.Column('document_type', sa.Enum('government_id', 'address_proof', 'photograph', 'other', name='document_type', native_enum=False), nullable=False),
        sa.Column('original_filename', sa.String(length=255), nullable=False),
        sa.Column('content_type', sa.String(length=100), nullable=False),
        sa.Column('size_bytes', sa.Integer(), nullable=False),
        sa.Column('storage_key', sa.String(length=500), nullable=False),
        sa.Column('verification_status', sa.Enum('not_uploaded', 'uploaded', 'under_review', 'verified', 'rejected', 'reupload_required', name='verification_status', native_enum=False), nullable=False),
        sa.Column('review_notes', sa.Text(), nullable=True),
        sa.Column('uploaded_by_id', sa.Uuid(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False, primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('storage_key'),
    )
    op.create_index('ix_learner_documents_learner_id', 'learner_documents', ['learner_id'], unique=False)
    op.create_index('ix_learner_documents_verification_status', 'learner_documents', ['verification_status'], unique=False)
    op.create_index('ix_learner_documents_document_type', 'learner_documents', ['document_type'], unique=False)
    op.create_table(
        'enrollment_forms',
        sa.Column('enrollment_id', sa.Uuid(), sa.ForeignKey('enrollments.id'), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False),
        sa.Column('terms_version', sa.String(length=20), nullable=False),
        sa.Column('snapshot', sa.JSON(), nullable=False),
        sa.Column('generated_by_id', sa.Uuid(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False, primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_enrollment_forms_enrollment_id', 'enrollment_forms', ['enrollment_id'], unique=True)
    op.create_table(
        'signature_records',
        sa.Column('enrollment_id', sa.Uuid(), sa.ForeignKey('enrollments.id'), nullable=False),
        sa.Column('form_id', sa.Uuid(), sa.ForeignKey('enrollment_forms.id'), nullable=False),
        sa.Column('learner_id', sa.Uuid(), sa.ForeignKey('learners.id'), nullable=False),
        sa.Column('signer_name', sa.String(length=255), nullable=False),
        sa.Column('consent', sa.Boolean(), nullable=False),
        sa.Column('signed_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('document_version', sa.String(length=20), nullable=False),
        sa.Column('signing_user_id', sa.Uuid(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('storage_key', sa.String(length=500), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False, primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('form_id'),
    )
    op.create_index('ix_signature_records_learner_id', 'signature_records', ['learner_id'], unique=False)
    op.create_index('ix_signature_records_enrollment_id', 'signature_records', ['enrollment_id'], unique=True)
    op.create_table(
        'audit_logs',
        sa.Column('actor_user_id', sa.Uuid(), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('action', sa.String(length=100), nullable=False),
        sa.Column('entity_type', sa.String(length=50), nullable=False),
        sa.Column('entity_id', sa.Uuid(), nullable=True),
        sa.Column('summary', sa.Text(), nullable=False),
        sa.Column('metadata', sa.JSON(), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False, primary_key=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_audit_logs_actor_user_id', 'audit_logs', ['actor_user_id'], unique=False)
    op.create_index('ix_audit_logs_entity_id', 'audit_logs', ['entity_id'], unique=False)
    op.create_index('ix_audit_logs_action', 'audit_logs', ['action'], unique=False)
    op.create_index('ix_audit_logs_entity_type', 'audit_logs', ['entity_type'], unique=False)
    op.create_foreign_key('fk_users_learner_id', 'users', 'learners', ['learner_id'], ['id'], ondelete='SET NULL')
    op.create_foreign_key('fk_enquiries_converted_learner_id', 'enquiries', 'learners', ['converted_learner_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    """Drop the full V1 schema."""
    op.drop_constraint('fk_enquiries_converted_learner_id', 'enquiries', type_='foreignkey')
    op.drop_constraint('fk_users_learner_id', 'users', type_='foreignkey')
    op.drop_index('ix_audit_logs_actor_user_id', table_name='audit_logs')
    op.drop_index('ix_audit_logs_entity_id', table_name='audit_logs')
    op.drop_index('ix_audit_logs_action', table_name='audit_logs')
    op.drop_index('ix_audit_logs_entity_type', table_name='audit_logs')
    op.drop_table('audit_logs')
    op.drop_index('ix_signature_records_learner_id', table_name='signature_records')
    op.drop_index('ix_signature_records_enrollment_id', table_name='signature_records')
    op.drop_table('signature_records')
    op.drop_index('ix_enrollment_forms_enrollment_id', table_name='enrollment_forms')
    op.drop_table('enrollment_forms')
    op.drop_index('ix_learner_documents_learner_id', table_name='learner_documents')
    op.drop_index('ix_learner_documents_verification_status', table_name='learner_documents')
    op.drop_index('ix_learner_documents_document_type', table_name='learner_documents')
    op.drop_table('learner_documents')
    op.drop_index('ix_enrollments_status', table_name='enrollments')
    op.drop_index('ix_enrollments_learner_id', table_name='enrollments')
    op.drop_index('ix_enrollments_enrollment_code', table_name='enrollments')
    op.drop_index('ix_enrollments_course_id', table_name='enrollments')
    op.drop_index('ix_enrollments_payment_status', table_name='enrollments')
    op.drop_table('enrollments')
    op.drop_index('ix_trial_lessons_trial_code', table_name='trial_lessons')
    op.drop_index('ix_trial_lessons_enquiry_id', table_name='trial_lessons')
    op.drop_index('ix_trial_lessons_prospect_name', table_name='trial_lessons')
    op.drop_index('ix_trial_lessons_learner_id', table_name='trial_lessons')
    op.drop_index('ix_trial_lessons_preferred_date', table_name='trial_lessons')
    op.drop_index('ix_trial_lessons_status', table_name='trial_lessons')
    op.drop_table('trial_lessons')
    op.drop_index('ix_learners_full_name', table_name='learners')
    op.drop_index('ix_learners_phone_number', table_name='learners')
    op.drop_index('ix_learners_learner_code', table_name='learners')
    op.drop_index('ix_learners_status', table_name='learners')
    op.drop_table('learners')
    op.drop_index('ix_enquiries_full_name', table_name='enquiries')
    op.drop_index('ix_enquiries_status', table_name='enquiries')
    op.drop_index('ix_enquiries_source', table_name='enquiries')
    op.drop_index('ix_enquiries_phone_number', table_name='enquiries')
    op.drop_index('ix_enquiries_interested_course_id', table_name='enquiries')
    op.drop_index('ix_enquiries_enquiry_code', table_name='enquiries')
    op.drop_table('enquiries')
    op.drop_index('ix_users_email', table_name='users')
    op.drop_index('ix_users_role', table_name='users')
    op.drop_table('users')
    op.drop_index('ix_courses_slug', table_name='courses')
    op.drop_table('courses')
