// src/lib/errorLog/adapter.ts
//
// The error log talks to PostgreSQL through one small function type; the adapter from TypeORM's answers to plain rows lives ONCE in dsp-shared/errorLog. This file only keeps the old import path.
export { rowsOf, fromDataSource } from "dsp-shared/errorLog";
