# DE（每日英文 PWA）

像遊戲一樣的英文練習，一關約 5–10 分鐘，一天想玩幾關都可以，每關都有經驗值。
每關有新單字和 4 題文法，題目隨機打散、文法穿插在中間（例句填空、看中文選英文），答完馬上看對錯和中文解釋；
答錯的題目最後改成拼字再練一次，並在第 1、3、7 天複習。學過的字收進圖鑑，首頁地圖上的角色每過一關就跑到下一關。
程度設定為多益 750 以上。單字和文法題由 AI 每天產生，出題規則寫在 [prompts/daily.md](prompts/daily.md)；練習題由程式用單字資料組出。

用手機瀏覽器打開網址，再「安裝到主畫面」，之後就像一般 App 一樣，點圖示就能用。

## 第一次使用

1. 用 Android 的 Chrome 打開網址，點首頁的「📲 安裝到主畫面」（或 Chrome 選單 →「加到主畫面」）。
2. 打開 App →「設定」→ 貼上 Gemini API 金鑰（到 aistudio.google.com 免費申請）。
3. 在「設定」按「📅 加到 Google 日曆」，在日曆頁面按「儲存」，每天就會收到提醒。

## 和規則檔（prompts/build-app.md）不同的地方

規則檔原本是寫給 Expo 手機 App 的，改成 PWA 後有這些調整：

| 規則 | PWA 的做法 | 原因 |
| --- | --- | --- |
| 資料存在 expo-sqlite | 存在瀏覽器的 IndexedDB（同樣是 words、daily_sessions、flags 三張表） | 瀏覽器沒有 SQLite |
| API 金鑰放 .env 或 expo-secure-store | 在設定頁輸入，只存在手機的 IndexedDB | 網頁的 .env 會被打包進公開的程式碼，金鑰會外洩 |
| 用 claude-sonnet-5-5 出題 | 預設改用 Google Gemini 免費方案，設定頁可切回 Claude | 不想付費 |
| 用 mode="grade" 請 AI 批改 | 在手機上直接比對答案，解析使用出題時一起產生的內容 | 省一次 AI 呼叫和免費額度 |
| 單字卡 → 短文 → 5 題（3 文法 + 2 閱讀） | 新字介紹 + 多種單字題型 + 2 題文法，不再有短文和閱讀題 | 使用者要求改成 Duolingo 式流程，並縮短產生時間 |
| 每天一份題目、2 題文法 | 一天可以連續玩很多關，每關 4 題文法；題目打散，不先給新字答案 | 使用者要求多練、文法多一點 |
| 每次打開才產生題目 | 首頁一打開就在背景產生；每玩完一關就先準備好下一關 | 縮短等待時間 |
| 21:00 本地推播，未完成才通知 | Google 日曆每天提醒；打開 App 時如果過了提醒時間又還沒學，首頁會顯示提醒 | PWA 沒有伺服器就不能自己排推播，而規則不准建伺服器 |

## 開發

需要 Node.js 24。

```powershell
npm install
npm run dev        # 本機開發：http://localhost:5173
npm test           # 跑測試
npm run build      # 型別檢查 + 建置到 dist/
```

改了 `prompts/daily.md` 之後重新建置，App 就會用新的出題規則。

## 部署

推到 GitHub 的 `main` 分支後，GitHub Actions（`.github/workflows/deploy.yml`）會自動跑測試、建置，並發佈到 GitHub Pages：
`https://<你的帳號>.github.io/<repo 名稱>/`

## 注意

- 學習紀錄只存在那支手機的瀏覽器裡。清除 Chrome 的網站資料，或從主畫面移除 App 時選擇刪除資料，紀錄就會不見。
- Gemini 免費方案送出的內容（出題要求、已學單字）會被 Google 用來改善產品。
