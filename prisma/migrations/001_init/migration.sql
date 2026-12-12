CREATE EXTENSION IF NOT EXISTS vector;
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "sources" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "slug" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "source_configurations" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sourceId" UUID NOT NULL,
    "settings" JSONB NOT NULL,

    CONSTRAINT "source_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scraper_checkpoints" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sourceId" UUID NOT NULL,
    "through" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scraper_checkpoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scraping_jobs" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sourceId" UUID NOT NULL,
    "run" TEXT NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "scraping_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scraping_logs" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sourceId" UUID NOT NULL,
    "message" TEXT NOT NULL,

    CONSTRAINT "scraping_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "news_clusters" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "key" TEXT NOT NULL,
    "first" TIMESTAMP(3) NOT NULL,
    "last" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "news_clusters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "articles" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sourceId" UUID NOT NULL,
    "canonical" TEXT NOT NULL,
    "original" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "normalized" TEXT NOT NULL,
    "author" TEXT,
    "published" TIMESTAMP(3) NOT NULL,
    "modified" TIMESTAMP(3),
    "language" TEXT NOT NULL,
    "description" TEXT,
    "keywords" TEXT[],
    "category" TEXT NOT NULL,
    "content" TEXT,
    "hash" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "scraped" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "article_versions" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "articleId" UUID NOT NULL,
    "hash" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "article_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "article_embeddings" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "articleId" UUID NOT NULL,
    "model" TEXT NOT NULL,
    "vector" vector(384),

    CONSTRAINT "article_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "news_cluster_articles" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "articleId" UUID NOT NULL,
    "clusterId" UUID NOT NULL,
    "primary" BOOLEAN NOT NULL,

    CONSTRAINT "news_cluster_articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "syllabus_versions" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" TEXT NOT NULL,
    "url" TEXT NOT NULL,

    CONSTRAINT "syllabus_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "syllabus_topics" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "versionId" UUID NOT NULL,
    "examStage" TEXT NOT NULL,
    "paper" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "subtopic" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "keywords" TEXT[],
    "vector" vector(384),

    CONSTRAINT "syllabus_topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "article_syllabus_mappings" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "articleId" UUID NOT NULL,
    "topicId" UUID NOT NULL,
    "similarity" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "article_syllabus_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "article_relevance_scores" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "articleId" UUID NOT NULL,
    "score" INTEGER NOT NULL,
    "prelims" INTEGER NOT NULL,
    "mains" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "importance" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "breakdown" JSONB NOT NULL,
    "model" TEXT NOT NULL,

    CONSTRAINT "article_relevance_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "article_summaries" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "articleId" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "model" TEXT NOT NULL,

    CONSTRAINT "article_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "previous_year_questions" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "year" INTEGER NOT NULL,
    "examStage" TEXT NOT NULL,
    "paper" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "answer" TEXT,
    "marks" DOUBLE PRECISION NOT NULL,
    "subject" TEXT NOT NULL,
    "topicId" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "vector" vector(384),

    CONSTRAINT "previous_year_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "article_pyq_mappings" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "articleId" UUID NOT NULL,
    "pyqId" UUID NOT NULL,
    "similarity" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "article_pyq_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_mcqs" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "articleId" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "answer" INTEGER NOT NULL,
    "fingerprint" TEXT NOT NULL,

    CONSTRAINT "practice_mcqs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mains_questions" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "articleId" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "fingerprint" TEXT NOT NULL,

    CONSTRAINT "mains_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processing_jobs" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "run" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL,

    CONSTRAINT "processing_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_processing_logs" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "articleId" UUID NOT NULL,
    "model" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "ai_processing_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_compilations" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "daily_compilations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_compilations" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "weekly_compilations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monthly_compilations" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3) NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "monthly_compilations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sources_slug_key" ON "sources"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "source_configurations_sourceId_key" ON "source_configurations"("sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "scraper_checkpoints_sourceId_key" ON "scraper_checkpoints"("sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "scraping_jobs_run_key" ON "scraping_jobs"("run");

-- CreateIndex
CREATE INDEX "scraping_jobs_sourceId_idx" ON "scraping_jobs"("sourceId");

-- CreateIndex
CREATE INDEX "scraping_logs_sourceId_idx" ON "scraping_logs"("sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "news_clusters_key_key" ON "news_clusters"("key");

-- CreateIndex
CREATE UNIQUE INDEX "articles_canonical_key" ON "articles"("canonical");

-- CreateIndex
CREATE INDEX "articles_sourceId_idx" ON "articles"("sourceId");

-- CreateIndex
CREATE INDEX "articles_hash_idx" ON "articles"("hash");

-- CreateIndex
CREATE INDEX "articles_normalized_idx" ON "articles"("normalized");

-- CreateIndex
CREATE INDEX "articles_status_published_id_idx" ON "articles"("status", "published", "id");

-- CreateIndex
CREATE INDEX "article_versions_articleId_idx" ON "article_versions"("articleId");

-- CreateIndex
CREATE UNIQUE INDEX "article_versions_articleId_hash_key" ON "article_versions"("articleId", "hash");

-- CreateIndex
CREATE UNIQUE INDEX "article_embeddings_articleId_key" ON "article_embeddings"("articleId");

-- CreateIndex
CREATE UNIQUE INDEX "news_cluster_articles_articleId_key" ON "news_cluster_articles"("articleId");

-- CreateIndex
CREATE INDEX "news_cluster_articles_clusterId_idx" ON "news_cluster_articles"("clusterId");

-- CreateIndex
CREATE UNIQUE INDEX "syllabus_versions_version_key" ON "syllabus_versions"("version");

-- CreateIndex
CREATE INDEX "syllabus_topics_versionId_idx" ON "syllabus_topics"("versionId");

-- CreateIndex
CREATE UNIQUE INDEX "syllabus_topics_versionId_paper_subtopic_key" ON "syllabus_topics"("versionId", "paper", "subtopic");

-- CreateIndex
CREATE INDEX "article_syllabus_mappings_articleId_idx" ON "article_syllabus_mappings"("articleId");

-- CreateIndex
CREATE INDEX "article_syllabus_mappings_topicId_idx" ON "article_syllabus_mappings"("topicId");

-- CreateIndex
CREATE UNIQUE INDEX "article_syllabus_mappings_articleId_topicId_key" ON "article_syllabus_mappings"("articleId", "topicId");

-- CreateIndex
CREATE UNIQUE INDEX "article_relevance_scores_articleId_key" ON "article_relevance_scores"("articleId");

-- CreateIndex
CREATE INDEX "article_relevance_scores_score_idx" ON "article_relevance_scores"("score");

-- CreateIndex
CREATE UNIQUE INDEX "article_summaries_articleId_key" ON "article_summaries"("articleId");

-- CreateIndex
CREATE INDEX "previous_year_questions_topicId_idx" ON "previous_year_questions"("topicId");

-- CreateIndex
CREATE UNIQUE INDEX "previous_year_questions_year_examStage_paper_number_key" ON "previous_year_questions"("year", "examStage", "paper", "number");

-- CreateIndex
CREATE INDEX "article_pyq_mappings_articleId_idx" ON "article_pyq_mappings"("articleId");

-- CreateIndex
CREATE INDEX "article_pyq_mappings_pyqId_idx" ON "article_pyq_mappings"("pyqId");

-- CreateIndex
CREATE UNIQUE INDEX "article_pyq_mappings_articleId_pyqId_key" ON "article_pyq_mappings"("articleId", "pyqId");

-- CreateIndex
CREATE UNIQUE INDEX "practice_mcqs_fingerprint_key" ON "practice_mcqs"("fingerprint");

-- CreateIndex
CREATE INDEX "practice_mcqs_articleId_idx" ON "practice_mcqs"("articleId");

-- CreateIndex
CREATE UNIQUE INDEX "mains_questions_fingerprint_key" ON "mains_questions"("fingerprint");

-- CreateIndex
CREATE INDEX "mains_questions_articleId_idx" ON "mains_questions"("articleId");

-- CreateIndex
CREATE UNIQUE INDEX "processing_jobs_run_key" ON "processing_jobs"("run");

-- CreateIndex
CREATE INDEX "ai_processing_logs_articleId_idx" ON "ai_processing_logs"("articleId");

-- CreateIndex
CREATE UNIQUE INDEX "daily_compilations_start_key" ON "daily_compilations"("start");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_compilations_start_key" ON "weekly_compilations"("start");

-- CreateIndex
CREATE UNIQUE INDEX "monthly_compilations_start_key" ON "monthly_compilations"("start");

-- AddForeignKey
ALTER TABLE "source_configurations" ADD CONSTRAINT "source_configurations_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scraper_checkpoints" ADD CONSTRAINT "scraper_checkpoints_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scraping_jobs" ADD CONSTRAINT "scraping_jobs_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scraping_logs" ADD CONSTRAINT "scraping_logs_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "articles" ADD CONSTRAINT "articles_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "article_versions" ADD CONSTRAINT "article_versions_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "article_embeddings" ADD CONSTRAINT "article_embeddings_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_cluster_articles" ADD CONSTRAINT "news_cluster_articles_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_cluster_articles" ADD CONSTRAINT "news_cluster_articles_clusterId_fkey" FOREIGN KEY ("clusterId") REFERENCES "news_clusters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "syllabus_topics" ADD CONSTRAINT "syllabus_topics_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "syllabus_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "article_syllabus_mappings" ADD CONSTRAINT "article_syllabus_mappings_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "article_syllabus_mappings" ADD CONSTRAINT "article_syllabus_mappings_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "syllabus_topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "article_relevance_scores" ADD CONSTRAINT "article_relevance_scores_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "article_summaries" ADD CONSTRAINT "article_summaries_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "previous_year_questions" ADD CONSTRAINT "previous_year_questions_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "syllabus_topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "article_pyq_mappings" ADD CONSTRAINT "article_pyq_mappings_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "article_pyq_mappings" ADD CONSTRAINT "article_pyq_mappings_pyqId_fkey" FOREIGN KEY ("pyqId") REFERENCES "previous_year_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_mcqs" ADD CONSTRAINT "practice_mcqs_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mains_questions" ADD CONSTRAINT "mains_questions_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_processing_logs" ADD CONSTRAINT "ai_processing_logs_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX articles_fts ON articles USING gin(to_tsvector('simple', title || ' ' || coalesce(content,'')));
CREATE INDEX embedding_cosine ON article_embeddings USING hnsw(vector vector_cosine_ops);
CREATE INDEX pyq_cosine ON previous_year_questions USING hnsw(vector vector_cosine_ops);
CREATE UNIQUE INDEX one_primary ON news_cluster_articles ("clusterId") WHERE "primary";
