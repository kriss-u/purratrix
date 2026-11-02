-- CreateTable
CREATE TABLE "registry_entry" (
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "spec" JSONB NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'active',

    CONSTRAINT "registry_entry_pkey" PRIMARY KEY ("kind","key")
);

-- CreateTable
CREATE TABLE "roadmap" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "program" TEXT NOT NULL,
    "degree" TEXT NOT NULL,
    "context" JSONB NOT NULL DEFAULT '{}',
    "published_version_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roadmap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roadmap_version" (
    "id" UUID NOT NULL,
    "roadmap_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "state" TEXT NOT NULL,
    "rev" INTEGER NOT NULL DEFAULT 0,
    "doc" JSONB NOT NULL,
    "label" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roadmap_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roadmap_published" (
    "roadmap_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "compile_rev" INTEGER NOT NULL,
    "graph" JSONB NOT NULL,
    "compiled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roadmap_published_pkey" PRIMARY KEY ("roadmap_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roadmap_slug_key" ON "roadmap"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "roadmap_version_roadmap_id_number_key" ON "roadmap_version"("roadmap_id", "number");

-- AddForeignKey
ALTER TABLE "roadmap_version" ADD CONSTRAINT "roadmap_version_roadmap_id_fkey" FOREIGN KEY ("roadmap_id") REFERENCES "roadmap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roadmap_published" ADD CONSTRAINT "roadmap_published_roadmap_id_fkey" FOREIGN KEY ("roadmap_id") REFERENCES "roadmap"("id") ON DELETE CASCADE ON UPDATE CASCADE;
