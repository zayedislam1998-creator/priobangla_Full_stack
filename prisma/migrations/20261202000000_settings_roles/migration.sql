BEGIN;

ALTER TABLE "AuditEvent" ADD COLUMN "details" JSONB;

CREATE TABLE "SiteSetting" (
    "key" VARCHAR(120) NOT NULL,
    "value" JSONB NOT NULL,
    "updatedBy" UUID,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "SiteSetting_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "SiteSetting_updatedBy_updatedAt_idx" ON "SiteSetting"("updatedBy", "updatedAt");
ALTER TABLE "SiteSetting" ADD CONSTRAINT "SiteSetting_updatedBy_fkey" FOREIGN KEY ("updatedBy") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "Role" ("id", "key", "label") VALUES
  (gen_random_uuid(), 'administrator', 'Administrator'),
  (gen_random_uuid(), 'manager', 'Manager'),
  (gen_random_uuid(), 'editor', 'Editor'),
  (gen_random_uuid(), 'member', 'Member')
ON CONFLICT ("key") DO UPDATE SET "label" = EXCLUDED."label";

INSERT INTO "Permission" ("id", "key") VALUES
  (gen_random_uuid(), 'dashboard'),
  (gen_random_uuid(), 'content'),
  (gen_random_uuid(), 'posts'),
  (gen_random_uuid(), 'builder'),
  (gen_random_uuid(), 'pageSections'),
  (gen_random_uuid(), 'packages'),
  (gen_random_uuid(), 'people'),
  (gen_random_uuid(), 'settings')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM (VALUES
  ('administrator', 'dashboard'), ('administrator', 'content'), ('administrator', 'posts'),
  ('administrator', 'builder'), ('administrator', 'pageSections'), ('administrator', 'packages'),
  ('administrator', 'people'), ('administrator', 'settings'),
  ('manager', 'dashboard'), ('manager', 'content'), ('manager', 'posts'),
  ('manager', 'builder'), ('manager', 'pageSections'), ('manager', 'packages'), ('manager', 'people'),
  ('editor', 'dashboard'), ('editor', 'content'), ('editor', 'posts'),
  ('editor', 'builder'), ('editor', 'pageSections'), ('editor', 'people')
) AS grants("roleKey", "permissionKey")
JOIN "Role" AS role ON role."key" = grants."roleKey"
JOIN "Permission" AS permission ON permission."key" = grants."permissionKey"
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

COMMIT;