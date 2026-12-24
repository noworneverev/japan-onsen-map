# Firebase 雲端登入與同步設定指南

本應用程式支援 **Google 登入** 與 **Firestore 即時雲端同步**（打卡紀錄、溫泉護照印章、想去清單、社群補充溫泉）。  
未設定 Firebase 時會自動以「本機模式」運行，所有資料會安全保存在瀏覽器中；完成以下步驟即可升級為跨裝置雲端同步。

## 步驟 1：建立 Firebase 專案
1. 前往 [Firebase Console](https://console.firebase.google.com/) 建立新專案（例如 `japan-onsen-yucho`）。
2. 在專案首頁點擊 **新增應用程式 → 網頁（`</>`）**，取得 `firebaseConfig` 物件。

## 步驟 2：啟用 Google 登入
1. 左側選單進入 **Authentication（驗證）→ Sign-in method**。
2. 啟用 **Google** 登入提供者，填寫專案支援電子郵件後儲存。
3. 若部署到正式網域（例如 Vercel / Cloudflare Pages / Firebase Hosting），請於 **Authentication → Settings → Authorized domains** 新增該網域（本機開發 `localhost` 預設已允許）。

## 步驟 3：建立 Cloud Firestore 資料庫
1. 左側選單進入 **Firestore Database → 建立資料庫**（推薦選 `asia-northeast1` 東京節點，對台灣與日本延遲最低）。
2. 將專案根目錄的 [`firestore.rules`](../firestore.rules) 內容貼上至 **Rules（規則）** 並發布。

## 步驟 4：填入設定金鑰（二擇一）
- **方法 A（推薦，適合部署）**：複製 `.env.example` 為 `.env.local`，填入對應欄位後重新執行 `npm run dev` 或 `npm run build`：
  ```env
  VITE_FIREBASE_API_KEY=...
  VITE_FIREBASE_AUTH_DOMAIN=...
  VITE_FIREBASE_PROJECT_ID=...
  VITE_FIREBASE_STORAGE_BUCKET=...
  VITE_FIREBASE_MESSAGING_SENDER_ID=...
  VITE_FIREBASE_APP_ID=...
  ```
- **方法 B（快速測試免重啟）**：直接在應用程式右上角點擊帳號 →「連結 Firebase 設定」，貼上 `firebaseConfig` 即可啟用！
