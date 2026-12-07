# FocusFlow AI 後端第一階段

使用 Node.js 22 以上與 PostgreSQL。從專案根目錄執行。

1. 執行 `npm ci`。
2. 執行 `Copy-Item .env.example .env`，在 `.env` 填入兩組不同的測試密碼，每組至少 12 字元。資料庫位於本機時，也可用學生 `student`、教師 `teacher` 作為展示密碼。
3. 啟動 Docker Desktop 後執行 `docker compose up -d --wait`。若已有 PostgreSQL，改填 `DATABASE_URL`。
4. 執行 `npm run db:migrate`，接著執行 `npm run db:seed`。
5. 執行 `npm start`，開啟 http://127.0.0.1:8732/ ，點選「立即開始」進入登入頁。

| 測試身分 | 帳號 |
| --- | --- |
| 學生 | `student@test.com` |
| 教師 | `teacher@test.com` |

`npm test` 使用嵌入式 PostgreSQL 跑遷移及 HTTP 驗收。Seeder 重跑會保留既有帳號與密碼。若透過 HTTPS 代理提供服務，`PUBLIC_ORIGIN` 填瀏覽器使用的實際來源。部署多個服務實例前，登入節流須移至共用層。課程、修課資格與完成進度已接 PostgreSQL。請見 [師生課程串接](COURSES.md)。收藏及自我評量仍保留在瀏覽器。

## 第一階段端點

- `POST /api/v1/auth/login` 以 Email 與密碼登入，設定工作階段 Cookie。
- `GET /api/v1/auth/me` 讀取登入帳號的基本資料。
- `POST /api/v1/auth/logout` 撤銷工作階段並清除 Cookie。
- `GET /api/v1/teacher/session` 驗證教師身分。

## LINE 登入

請見 [LINE 登入設定](LINE-LOGIN.md)。
