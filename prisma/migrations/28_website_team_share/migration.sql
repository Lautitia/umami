CREATE TABLE "website_team_share" (
    "website_id" UUID NOT NULL REFERENCES "website"("website_id") ON DELETE CASCADE ON UPDATE CASCADE,
    "team_id" UUID NOT NULL REFERENCES "team"("team_id") ON DELETE CASCADE ON UPDATE CASCADE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("website_id", "team_id")
);

CREATE INDEX "website_team_share_team_id_idx" ON "website_team_share"("team_id");
