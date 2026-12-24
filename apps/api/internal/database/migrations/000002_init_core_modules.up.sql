-- ============================================================
-- PROGSHOL: 15 TABEL INTI (Melengkapi 4 tabel fondasi = 19 tabel)
-- Konvensi:
-- - Primary Key: UUID
-- - Nominal Rupiah: BIGINT (tanpa float)
-- - Snapshot & Audit: JSONB
-- ============================================================

-- 1. Tabel Permissions
CREATE TABLE IF NOT EXISTS permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(100) NOT NULL UNIQUE, -- misal: program.create, program.approve, finance.record
    name VARCHAR(150) NOT NULL,
    module VARCHAR(50) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel Role Permissions (Relasi M:N Role <-> Permission)
CREATE TABLE IF NOT EXISTS role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role_id, permission_id)
);

-- 3. Tabel Programs
CREATE TABLE IF NOT EXISTS programs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE, -- misal: PRG-2026-001
    name VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    objective TEXT NOT NULL, -- Tujuan pelaksanaan
    work_year_id UUID NOT NULL REFERENCES work_years(id) ON DELETE RESTRICT,
    division_id UUID NOT NULL REFERENCES divisions(id) ON DELETE RESTRICT, -- Divisi Penanggung Jawab (BR-01)
    pic_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT, -- PIC Utama (BR-03)
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    target_audience TEXT NOT NULL, -- Sasaran
    expected_output TEXT NOT NULL, -- Output yang diharapkan
    status VARCHAR(30) NOT NULL DEFAULT 'draft' CHECK (
        status IN ('draft', 'submitted', 'revision', 'rejected', 'approved', 'in_progress', 'completed')
    ),
    progress_percent SMALLINT NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    submitted_at TIMESTAMPTZ,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_programs_date_range CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_programs_filter ON programs(work_year_id, division_id, status);
CREATE INDEX IF NOT EXISTS idx_programs_pic ON programs(pic_user_id);
CREATE INDEX IF NOT EXISTS idx_programs_created_by ON programs(created_by);

-- 4. Tabel Program Supporting Divisions (Divisi Pendukung - BR-02)
CREATE TABLE IF NOT EXISTS program_supporting_divisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    division_id UUID NOT NULL REFERENCES divisions(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (program_id, division_id)
);

-- 5. Tabel Program Members (Anggota Pelaksana - BR-04)
CREATE TABLE IF NOT EXISTS program_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL, -- Opsional jika anggota belum punya akun aplikasi
    member_name VARCHAR(150) NOT NULL,
    role_in_program VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_program_members_program_id ON program_members(program_id);

-- 6. Tabel Program Approvals (Riwayat Keputusan Keimaman - BR-05 & BR-06)
CREATE TABLE IF NOT EXISTS program_approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    approver_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    decision VARCHAR(30) NOT NULL CHECK (decision IN ('approved', 'revision_requested', 'rejected')),
    notes TEXT,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_program_approvals_program_id ON program_approvals(program_id);

-- 7. Tabel Program Budgets (Rincian Komponen Anggaran Aktif - BR-09 & BR-10)
CREATE TABLE IF NOT EXISTS program_budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    item_name VARCHAR(150) NOT NULL,
    description TEXT,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit VARCHAR(50) NOT NULL, -- paket, orang, pcs, hari, dll.
    unit_price BIGINT NOT NULL CHECK (unit_price >= 0),
    total_amount BIGINT NOT NULL CHECK (total_amount = quantity * unit_price),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_program_budgets_program_id ON program_budgets(program_id);

-- 8. Tabel Budget Revisions (Pengajuan & Riwayat Revisi Anggaran - BR-11, BR-12, BR-13)
CREATE TABLE IF NOT EXISTS budget_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL CHECK (revision_number > 0),
    reason TEXT NOT NULL,
    previous_total BIGINT NOT NULL CHECK (previous_total >= 0),
    proposed_total BIGINT NOT NULL CHECK (proposed_total >= 0),
    previous_items JSONB NOT NULL, -- Snapshot komponen anggaran lama
    proposed_items JSONB NOT NULL, -- Rincian komponen anggaran baru yang diajukan
    status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    requested_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (program_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_budget_revisions_program_status ON budget_revisions(program_id, status);

-- 9. Tabel Budget Revision Approvals (Keputusan Keimaman atas Revisi Anggaran)
CREATE TABLE IF NOT EXISTS budget_revision_approvals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    budget_revision_id UUID NOT NULL REFERENCES budget_revisions(id) ON DELETE CASCADE,
    approver_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    decision VARCHAR(30) NOT NULL CHECK (decision IN ('approved', 'rejected')),
    notes TEXT,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budget_rev_approvals_rev_id ON budget_revision_approvals(budget_revision_id);

-- 10. Tabel Budget Reviews (Pemeriksaan & Catatan Kelayakan oleh Keuangan - BR-07 & BR-08)
CREATE TABLE IF NOT EXISTS budget_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    budget_revision_id UUID REFERENCES budget_revisions(id) ON DELETE SET NULL,
    reviewer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status VARCHAR(30) NOT NULL CHECK (status IN ('feasible', 'needs_clarification', 'noted')),
    notes TEXT NOT NULL,
    recommendations TEXT,
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budget_reviews_program_id ON budget_reviews(program_id);

-- 11. Tabel Budget Transactions (Realisasi Pengeluaran oleh Keuangan - BR-14)
CREATE TABLE IF NOT EXISTS budget_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    budget_item_id UUID NOT NULL REFERENCES program_budgets(id) ON DELETE RESTRICT,
    transaction_date DATE NOT NULL,
    amount BIGINT NOT NULL CHECK (amount > 0),
    description TEXT NOT NULL,
    receipt_url TEXT,
    recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budget_transactions_program_id ON budget_transactions(program_id);
CREATE INDEX IF NOT EXISTS idx_budget_transactions_item_id ON budget_transactions(budget_item_id);

-- 12. Tabel Program Progress (Riwayat Monitoring Progres - BR-15)
CREATE TABLE IF NOT EXISTS program_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    progress_percent SMALLINT NOT NULL CHECK (progress_percent >= 0 AND progress_percent <= 100),
    progress_note TEXT NOT NULL,
    obstacles TEXT,
    documentation_url TEXT,
    recorded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_program_progress_program_id ON program_progress(program_id);

-- 13. Tabel Program Evaluations (Evaluasi Pasca Program Selesai - BR-16)
CREATE TABLE IF NOT EXISTS program_evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL UNIQUE REFERENCES programs(id) ON DELETE CASCADE,
    status VARCHAR(30) NOT NULL DEFAULT 'not_evaluated' CHECK (
        status IN ('not_evaluated', 'in_progress', 'completed')
    ),
    execution_result TEXT,
    achieved_targets TEXT,
    unachieved_targets TEXT,
    obstacles TEXT,
    improvement_suggestions TEXT,
    total_realization BIGINT NOT NULL DEFAULT 0 CHECK (total_realization >= 0),
    documentation_url TEXT,
    evaluated_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    evaluated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Tabel Program Attachments (Metadata Lampiran File Storage)
CREATE TABLE IF NOT EXISTS program_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    category VARCHAR(30) NOT NULL DEFAULT 'general' CHECK (
        category IN ('general', 'proposal', 'receipt', 'documentation', 'evaluation')
    ),
    file_name VARCHAR(255) NOT NULL,
    file_url TEXT NOT NULL,
    mime_type VARCHAR(100),
    file_size_bytes BIGINT CHECK (file_size_bytes >= 0),
    uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_program_attachments_program_id ON program_attachments(program_id);

-- 15. Tabel Audit Logs (Jejak Audit Append-Only - BR-18)
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL, -- misal: program.created, program.approved, budget.revised
    entity_type VARCHAR(50) NOT NULL, -- misal: program, budget_revision, user
    entity_id UUID,
    before_data JSONB,
    after_data JSONB,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id, created_at DESC);