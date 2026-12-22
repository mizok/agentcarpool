# agentcarpool

**你的 coding agent 還有空位，讓家人一起搭。**

agentcarpool 把你電腦上的 [Codex CLI](https://developers.openai.com/codex) 變成一個簡單的聊天小幫手，家人用手機或瀏覽器就能使用。不用裝 App、不用碰終端機、沒有術語：打字說要做什麼、附上照片或檔案，成品就會回到聊天裡。

[English](README.md)

## 用起來像什麼

- **是聊天，不是控制台。** 家人說「幫我做一張週六派對的邀請卡」，就會收到一張 PNG。他們不會看到任何指令、路徑或程式碼。
- **每個人有自己的空間。** 每個人用自己的 6 位數密碼登入，對話、檔案、agent 的工作區都分開。你沒辦法從網頁看到他們的對話，他們也看不到你的。
- **真的會做事。** 底層就是 Codex：能寫文件、修照片、生成圖片、跑 Python，每段對話都記得前面聊過什麼。
- **很小。** 一個 Python 檔加一個 HTML 檔，只用標準函式庫。`python3 server.py` 就能跑。

適合彼此信任的小家庭（兩到五個人），不是給網路上的陌生人用的。

## 功能

- 手機優先的網頁聊天（電腦也能用），介面依瀏覽器語言自動切換英文或繁體中文
- 一次性邀請連結、每人一組密碼、裝置登入、改密碼、登出
- 對話清單：在不同對話之間切換、接著任何一段聊；每人最多 20 段，要刪哪些由本人決定
- 傳檔案和照片；agent 存下來的成品會以檔案和縮圖出現在聊天裡
- agent 工作時即時顯示進度
- 可選的「特別功能」選單（輸入 `/`），用好懂的名稱呼叫 [Codex skills](https://developers.openai.com/codex/skills)
- 沙盒：agent 只能讀寫登入者自己的工作區，而且不能連網

## 需要什麼

- **macOS**（Linux 也許能跑但沒測過；沙盒設定和縮圖都是照 macOS 寫的）
- **Python 3.9 以上**（macOS 內建的就可以）
- 支援權限設定檔（permission profile）的 **Codex CLI**（測試版本 0.178）
- 從外面用 HTTPS 連到這台電腦的方法，例如 [Tailscale Funnel](https://tailscale.com/kb/1223/funnel)
- 電腦要一直開著（接上電源時，蓋上螢幕也能繼續服務）

## 快速開始

```sh
git clone https://github.com/mizok/agentcarpool.git ~/agentcarpool
cd ~/agentcarpool

# 1. 建立資料夾和 agent 的沙盒設定
python3 server.py init --public-url https://your-mac.your-tailnet.ts.net

# 2. 幫 agent 登入。這跟你自己 ~/.codex 的登入是分開的
CODEX_HOME="$PWD/codex-home" codex login

# 3. 確認 agent 讀不到工作區以外的東西
python3 server.py check-sandbox

# 4. 啟動，並設定開機自動啟動（macOS）
python3 server.py install-service

# 5. 用 HTTPS 對外開放
tailscale funnel --bg 8765

# 6. 邀請家人（每條連結只能用一次，用來讓對方設定自己的密碼）
python3 server.py invite mom 媽媽 --lang zh-TW
python3 server.py invite me 我 --lang zh-TW
```

把連結傳給對方。不要自己點開別人的連結：誰先點開，誰就能設定那個帳號的密碼。之後大家只要打開你的網址、選自己的名字、輸入密碼就好。

忘記密碼？對那個人再執行一次 `invite`。會重設密碼、登出他所有的裝置；對話和檔案都還在。

## 加 skill

把 skill 資料夾（裡面有 `SKILL.md`）放進 `codex-home/skills/`，它就會出現在 `/` 選單裡。想取個好懂的名字，把 `skill-labels.example.json` 複製成 `skill-labels.json` 再修改。第三方 skill 安裝前請先讀過：agent 會照它的指示做事。

## 安全性

有保護的：

- **agent 依使用者各自關在沙盒裡。** Codex 用[權限設定檔](https://developers.openai.com/codex/permissions)執行：先禁止讀取整個檔案系統，只開放那個人的工作區和工具需要的系統路徑。它讀不到你的家目錄、其他人的資料夾、帳號檔、自己的登入憑證或任何對話紀錄，也不能連網。`python3 server.py check-sandbox` 會實際驗證；升級 Codex 後請再跑一次。權限設定檔是 Codex 的測試版功能。
- **獨立的 agent 設定。** `CODEX_HOME` 指向 `codex-home/`，你 `~/.codex` 裡的 plugin、MCP server 和設定別人都用不到。Codex 的記憶功能是關閉的。
- **不存明碼。** 密碼以加鹽的 PBKDF2 雜湊儲存，裝置憑證以 SHA-256 雜湊儲存。邀請碼只能用一次。
- **防亂猜。** 15 分鐘內猜錯 10 次，該帳號的密碼登入會暫停 15 分鐘。
- **只聽本機。** 伺服器只聽 127.0.0.1，對外只能經過你設定的 tunnel。

沒有保護的：

- **你是管理者。** 所有資料都在你的硬碟上，你在硬碟上就看得到。這裡的隱私是「使用網頁的人彼此之間」，不是防電腦的主人。
- **6 位數密碼是家用門鎖，不是銀行等級。** 任何人都能打開登入頁，看到使用者的名字。
- **agent 在工作區裡還是可能出錯**（例如覆蓋掉那個人的檔案）。每個人的 `AGENTS.md` 會要求它先問過再做。

**帳號條款：** 所有人的請求都跑在你幫 agent 登入的那個帳號上。和別人共用一個訂閱之前，請先確認服務商的使用條款，或改用 API key 幫 agent 登入。

## 檔案

```
server.py            整個伺服器和指令
index.html           整個網頁介面
templates/           各語言的 AGENTS.md、Codex 設定範本
tests/               用假 agent 跑的端對端測試
--- 執行時產生，不會進 git（見 .gitignore）---
users.json           帳號：名字、語言、密碼和裝置的雜湊
users/<帳號>/        convs/（每段對話一個 JSON）、workspace/（files/、tmp/、AGENTS.md）
codex-home/          agent 的設定、登入、skills 和對話紀錄
```

設定 `AGENTCARPOOL_DATA=/某個資料夾`，就能把所有執行資料放在 repo 外面。

## 開發

```sh
python3 -m unittest discover -s tests -v
```

測試會啟動真的伺服器，搭配假的 agent（`tests/fake_codex.py`），不需要 Codex 或帳號。

## 授權

[MIT](LICENSE)
