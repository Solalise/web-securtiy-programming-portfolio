import nextEnv from "@next/env";
import mongoose from "mongoose";
import ts from "typescript";
import { createRequire } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";

// Explicit maintenance command only. No page render or build performs DB writes.
const apply = process.argv.includes("--apply");
nextEnv.loadEnvConfig(process.cwd());
createRequire(import.meta.url)("../mongodb-dns.cjs").configureMongoDns();
async function readData(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}
const { welcomeNotices, presentationGuestbook } = await readData("../data/community-content.ts");
const { portfolioRelease } = await readData("../data/portfolio-release.ts");
const seedId = key => new mongoose.Types.ObjectId(createHash("sha256").update(`portfolio-presentation-v1:${key}`).digest("hex").slice(0, 24));

try {
  if (!process.env.MONGODB_URI) throw Error("MissingDatabaseConfiguration");
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection;
  const portfolio = await db.collection("projects").findOne({ slug: "portfolio" });
  const certificates = await db.collection("portfolioitems").find({ kind: "certification" }).toArray();
  const growth = await db.collection("growthevents").find({ title: /네트워크.*관리사|sqld/i }).toArray();
  const before = {
    notices: await db.collection("notices").countDocuments(),
    guestbookReal: await db.collection("guestbookentries").countDocuments({ isExample: { $ne: true } }),
    guestbookExamples: await db.collection("guestbookentries").countDocuments({ isExample: true }),
  };
  console.log(JSON.stringify({ mode: apply ? "apply" : "preview", before, planned: { defaultNotices: welcomeNotices.length, exampleGuestbook: presentationGuestbook.length }, certificationDates: certificates.map(({ title, date, achievedAt, year }) => ({ title, date, achievedAt, year })), relatedGrowth: growth.map(({ title, date }) => ({ title, date })) }));
  if (apply) {
    await mkdir(".local-finalization-backups", { recursive: true });
    const backup = `.local-finalization-backups/public-content-${Date.now()}-${randomBytes(3).toString("hex")}.json`;
    await writeFile(backup, JSON.stringify({ portfolio, certificates, growth, before }, null, 2), { flag: "wx" });
    let noticeInserts = 0, guestbookInserts = 0;
    for (const notice of welcomeNotices) {
      const collection = db.collection("notices"), id = seedId(`notice:${notice.id}`);
      if (await collection.findOne({ $or: [{ _id: id }, { title: notice.title }] }, { projection: { _id: 1 } })) continue;
      const result = await collection.updateOne({ _id: id, isDefault: true }, { $setOnInsert: { title: notice.title, content: notice.content, isDefault: true, createdAt: new Date(notice.createdAt), updatedAt: new Date(notice.updatedAt) } }, { upsert: true });
      noticeInserts += result.upsertedCount;
    }
    for (const entry of presentationGuestbook) {
      const result = await db.collection("guestbookentries").updateOne(
        { _id: seedId(entry.id), isExample: true },
        { $setOnInsert: { authorId: seedId(`unassigned-author:${entry.id}`).toString(), authorName: entry.authorName, body: entry.body, isExample: true, status: "visible", hasReply: false, reply: "", createdAt: new Date(entry.createdAt), updatedAt: new Date(entry.updatedAt) } },
        { upsert: true },
      );
      guestbookInserts += result.upsertedCount;
    }
    // A release marker makes subsequent runs preserve administrator edits.
    if (portfolio && portfolio.presentationRelease !== "2026-12-07") {
      const result = await db.collection("projects").updateOne({ _id: portfolio._id, updatedAt: portfolio.updatedAt }, { $set: { ...portfolioRelease, presentationRelease: "2026-12-07", updatedAt: new Date() } });
      if (!result.matchedCount) throw Error("ConcurrentProjectEdit");
    }
    let normalizedCertificates = 0, alignedGrowthRecords = 0;
    for (const certificate of certificates) {
      const fields = {};
      const date = certificate.achievedAt || certificate.date;
      if (/^\d{4}-\d{2}-\d{2}$/.test(date || "") && certificate.year !== Number(date.slice(0, 4))) fields.year = Number(date.slice(0, 4));
      if (certificate.title.toLowerCase().trim() === "sqld") fields.title = "SQLD (SQL 개발자)";
      if (certificate.description === "데이터베이스 관련 sql을 공부하여 취득하였습니다") fields.description = "데이터베이스와 SQL을 학습하고 SQLD 자격증을 취득했습니다.";
      if (!Object.keys(fields).length) continue;
      const result = await db.collection("portfolioitems").updateOne({ _id: certificate._id, updatedAt: certificate.updatedAt }, { $set: { ...fields, updatedAt: new Date() } });
      if (!result.matchedCount) throw Error("ConcurrentCertificateEdit");
      normalizedCertificates += result.modifiedCount;
    }
    // Use the existing certificate dates selected by the owner, not invented dates.
    for (const event of growth) {
      const certificate = certificates.find(item => /네트워크.*관리사/.test(event.title) ? /네트워크.*관리사/.test(item.title) : /sqld/i.test(item.title));
      const date = certificate?.achievedAt || certificate?.date;
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const title = /sqld/i.test(event.title) ? "SQLD 자격증 취득" : event.title;
      if (event.date === date && event.title === title) continue;
      const result = await db.collection("growthevents").updateOne({ _id: event._id, updatedAt: event.updatedAt }, { $set: { date, title, updatedAt: new Date() } });
      if (!result.matchedCount) throw Error("ConcurrentGrowthEdit");
      alignedGrowthRecords += result.modifiedCount;
    }
    const actualAfter = await db.collection("guestbookentries").countDocuments({ isExample: { $ne: true } });
    if (actualAfter !== before.guestbookReal) throw Error("RealGuestbookCountChanged");
    console.log(JSON.stringify({ noticeInserts, guestbookInserts, normalizedCertificates, alignedGrowthRecords, preservedRealGuestbook: actualAfter, backup }));
  }
} catch (error) {
  console.error(`Presentation data maintenance failed (${error instanceof Error ? error.name : "UnknownError"}).`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
