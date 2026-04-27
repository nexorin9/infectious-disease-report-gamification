import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

let db: Database.Database | null = null;

export function getDb(): Database.Database {
    if (!db) {
        const dbPath = process.env.DB_PATH || './data/reports.db';
        db = new Database(dbPath);
        db.pragma('journal_mode = WAL');
        db.pragma('foreign_keys = ON');
    }
    return db;
}

export function initDatabase(): void {
    const database = getDb();
    const schemaPath = join(__dirname, 'schema.sql');
    const schema = readFileSync(schemaPath, 'utf-8');
    database.exec(schema);
    console.log('数据库初始化完成');
}

export function closeDatabase(): void {
    if (db) {
        db.close();
        db = null;
    }
}

export function resetDatabase(): void {
    const database = getDb();
    database.exec(`
        DROP TABLE IF EXISTS reports;
        DROP TABLE IF EXISTS dept_achievements;
        DROP TABLE IF EXISTS challenge_records;
        DROP TABLE IF EXISTS achievement_definitions;
        DROP TABLE IF EXISTS seasons;
        DROP TABLE IF EXISTS depts;
    `);
    initDatabase();
}

export { Database };
