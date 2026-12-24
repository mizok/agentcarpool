<p align="center"><img src="docs/logo.png" width="112" alt="kahpoo 標誌"></p>

# 卡噗 Kahpoo

**順路，幫你一把：讓家人朋友也能用你電腦上的 AI。**

[English](README.md)

![卡噗的三個畫面：選自己的名字、跟卡噗聊天並收到做好的邀請卡、對話清單](docs/screens-zh-TW.png)

## 這是什麼？

你可能已經在電腦上用 [Codex](https://developers.openai.com/codex) 這類 AI 工具：它不只會回答問題，還真的會**動手做事**，例如做圖、寫文件、整理表格。

問題是，身邊的人不會打指令，也不會用你的電腦。

卡噗（Kahpoo，取自 carpool「共乘」的諧音）幫你在電腦上開一個聊天網頁。家人朋友用自己的手機打開網址，**像傳 LINE 一樣打字**，卡噗就會把事情做好，成品直接傳回聊天裡。

## 什麼是 Agent Carpool？

Agent Carpool 的意思是「AI 助手共乘」：一個人開車，順路的人一起搭。卡噗整個設計都照著這個比喻：

| 共乘 | 卡噗 |
|---|---|
| 🚗 一台車 | 你的電腦，加上你已經登入的 AI 帳號 |
| 🔑 駕駛 | 你。車是你的，誰能上車、油怎麼分配，都由你決定 |
| 💺 每人一個座位 | 每個人有自己的資料夾、對話和「請卡噗記住的事」，別人看不到，也碰不到 |
| ⛽ 油箱 | AI 帳號的用量額度，大家共用 |
| 🛑 油快沒了就先停 | 額度用到你設的那條線，其他人會先暫停，留一點給你自己 |
| 🙋 搭車的人不用有車 | 家人朋友不用付訂閱、不用安裝，有手機就能用 |

它是**共乘，不是叫車平台**：載的是你認識的人，不是陌生乘客。一份訂閱能不能這樣分享，要看你用的 AI 服務的條款，開放前請先確認。

## 可以請它做什麼？

- 「幫我做一張生日派對的邀請卡」→ 收到一張做好的圖片
- 「幫我寫一封信給房東，說熱水器壞了」→ 收到可以直接寄出的信
- 傳一張收據照片，「把金額整理成表格」→ 收到 Excel 檔
- 傳一張照片，「把背景換成白色」→ 收到修好的照片
- 「這週的晚餐菜單，冰箱有雞腿和高麗菜」→ 收到七天的菜單

## 用起來是什麼樣子？

1. 你傳給他一條**邀請連結**，他點開後自己設定一組 **6 位數密碼**
2. 之後打開網址，**點自己的名字、輸入密碼**就進來了（同一支手機會記住，不用每次輸入）
3. 打字、附上照片或檔案，按「送出」
4. 卡噗會顯示「處理中」。可以先去做別的事，晚點回來看
5. 做好的檔案會出現在聊天裡，點一下就能打開或下載

卡噗需要你做選擇時，會直接給按鈕、小樣圖或一張表單，點一點就好。想改圖的話，點開圖片、用手指圈出要改的地方；想針對某一段回覆，反白那段文字就能引用。

不用安裝任何 App，手機、平板、電腦的瀏覽器都可以用。

## 教卡噗記住事情

- **請卡噗記住的事**：點右上角的帳號圖示，寫下想讓它一直記得的事，例如「回答簡短一點」、「我女兒叫小米，6 歲」。卡噗每次做事前都會先讀。
- **自己的特別功能**：把常做的事存成你專屬的功能，有兩種方法：
  - 在輸入框打 `/`，選「**建立新的特別功能**」，再說明要記住什麼做法
  - 直接說「以後我說『做標籤』，就照這次的方式做」

  之後在輸入框打 `/` 就能選到它；不要了，也可以在那裡刪掉。
- **大家共用的特別功能**：由架設的人放進電腦裡，大家都能用，但其他人不能修改或刪除（做法見下面「常見問題」）。

每個人記住的事和自己的特別功能，其他人都看不到、也用不到。

## 每個人的資料是分開的

- 每個人有**自己的密碼、自己的對話、自己的檔案**
- 從網頁上，你看不到太太的對話，太太也看不到你的
- 卡噗幫一個人做事的時候，**只能碰那個人自己的資料夾**，碰不到你電腦上的其他東西
- 它可以**上網搜尋**最新資訊，但沒辦法從網路下載檔案或安裝程式

> 要說清楚的是：資料都存在你的電腦裡，所以電腦的主人（就是你）直接打開硬碟還是看得到。這裡的「分開」是指使用的人彼此看不到，不是連電腦主人都防。

## 你需要準備什麼

| 項目 | 說明 |
| --- | --- |
| 一台 Mac | 桌機或筆電都可以，要一直開著。卡噗會讓它保持清醒、不進入睡眠；筆電要接著電源才有效 |
| [Codex](https://developers.openai.com/codex) | 卡噗背後的 AI。需要 ChatGPT 付費方案或 OpenAI API key。也可以改用 [Claude Code](https://code.claude.com/)，見下方說明 |
| [Tailscale](https://tailscale.com/) | 免費。讓大家在外面也能用手機連到你家的電腦，而且是加密的 |

Mac 內建的 Python 就夠用，不需要另外安裝其他東西。

## 安裝步驟（大約 10 分鐘）

下面的指令都是在 Mac 的「終端機」App 裡輸入（在 Spotlight 搜尋「終端機」就找得到）。

**1. 安裝 AI 和 Tailscale**

- Codex：`npm install -g @openai/codex`（或 Claude Code：`curl -fsSL https://claude.ai/install.sh | bash`）
- [Tailscale](https://tailscale.com/download)：安裝並登入

**2. 下載卡噗，執行安裝程式**

```sh
git clone https://github.com/mizok/kahpoo.git ~/kahpoo
cd ~/kahpoo
./install.sh
```

它會一步一步問你，依序完成這些事：

- 選擇要用 Codex 還是 Claude
- 設定卡噗的網址：會先建議 Tailscale 給這台 Mac 的網址，按 Enter 就好
- 幫 AI 登入：這是卡噗專用的登入，跟你自己用的分開
- 檢查卡噗有沒有被關好：沒通過就會停在這裡，不會啟動卡噗
- 設定成開機自動啟動
- 建立你自己的帳號，並印出設定密碼的連結

中途遇到問題會停下來，告訴你怎麼修，修好後再執行一次就好。重新執行不會動到已經有的帳號、密碼和設定。

想先看看它會做什麼，可以執行 `./install.sh --dry-run`，它只會列出步驟，不會改動任何東西。

**3. 讓大家從外面連得到**

```sh
tailscale funnel --bg 8765
```

第一次執行時，可能會出現一個連結請你開啟「Funnel」功能，照著做就好。安裝程式不會自動做這一步，因為這會把卡噗放上網路（每個人還是要輸入自己的密碼）。

**4. 邀請家人**

```sh
python3 server.py invite mom 媽媽 --lang zh-TW
```

- `mom` 是**帳號代號**：只有你下指令時會用到，其他人不會看到。英文小寫開頭，後面可以接小寫英文、數字、`_` 或 `-`
- `媽媽` 是**畫面上顯示的名字**：用什麼語言都可以，登入時點的就是這個名字
- `--lang zh-TW` 讓卡噗用繁體中文回答（`--lang en` 是英文）

執行後會印出一個連結，**把它傳給那個人**（簡訊或任何聊天 App 都可以）。這個連結只能用一次，用來設定他自己的密碼。

> ⚠️ 不要自己點開別人的連結：誰先點開，誰就會設定那個帳號的密碼。

完成！之後大家只要打開你的卡噗網址就能使用。之後覺得哪裡怪怪的，可以執行 `python3 server.py doctor` 檢查一遍（它只會檢查，不會改任何東西）。

<details>
<summary>改成手動安裝</summary>

下面的指令都是在 Mac 的「終端機」App 裡輸入（在 Spotlight 搜尋「終端機」就找得到）。每一步都寫了它在做什麼。

**1. 下載 kahpoo**

```sh
git clone https://github.com/mizok/kahpoo.git ~/kahpoo
cd ~/kahpoo
```

這會在你的家目錄建立 `kahpoo` 資料夾。之後的指令都在這個資料夾裡執行。

**2. 讓大家能從外面連進來**

先安裝 [Tailscale](https://tailscale.com/download) 並登入，然後執行：

```sh
tailscale funnel --bg 8765
```

第一次執行時，它可能會給你一個網址，要你在網頁上開啟「Funnel」功能，照著做就好。完成後畫面上會出現**你的卡噗網址**，長得像 `https://你的電腦名稱.xxxx.ts.net`。把它記下來。

**3. 建立設定**

```sh
python3 server.py init --public-url https://你的電腦名稱.xxxx.ts.net
```

把網址換成上一步拿到的那個。這一步會建立需要的資料夾，並且把卡噗設定成「只能碰自己的資料夾」。

**4. 幫卡噗登入 Codex**

```sh
CODEX_HOME="$PWD/codex-home" codex login
```

這是**卡噗專用的登入**，跟你自己平常用的 Codex 分開。你自己的設定和外掛，其他人都用不到。

**5. 檢查卡噗有沒有被好好關起來**

```sh
python3 server.py check-sandbox
```

每一行都應該是 `PASS`。如果有 `FAIL`，先不要開放給別人用，請到 [Issues](https://github.com/mizok/kahpoo/issues) 回報。

**6. 啟動，並設定成開機自動啟動**

```sh
python3 server.py install-service
```

之後電腦重開機，卡噗也會自己啟動。

**7. 邀請家人朋友**

```sh
python3 server.py invite mom 媽媽 --lang zh-TW
```

- `mom` 是**帳號代號**：只有你下指令時會用到，其他人看不到。只能用英文小寫開頭，後面可以接小寫英文、數字、`_`、`-`
- `媽媽` 是**畫面上顯示的名字**：可以用中文，大家選人時看到的就是它
- `--lang zh-TW` 讓卡噗用繁體中文回覆，英文就用 `--lang en`

畫面會印出一條連結，**傳給那個人**（LINE、簡訊都可以）。這條連結只能用一次，用來設定他自己的密碼。

> ⚠️ 不要自己先點開別人的連結：誰先點開，誰就能設定那個帳號的密碼。

完成！之後大家只要打開你的卡噗網址就能使用。

</details>

## 常用指令

都在 `~/kahpoo` 資料夾裡執行。

| 想做什麼 | 指令 |
| --- | --- |
| 邀請新的人 | `python3 server.py invite grandma 阿嬤 --lang zh-TW` |
| 有人忘記密碼 | 對他再跑一次 `invite`，名字和語言不用再寫：`python3 server.py invite grandma` |
| 重新啟動卡噗 | `launchctl kickstart -k gui/$(id -u)/local.kahpoo` |
| 檢查一切是否正常 | `python3 server.py doctor` |
| 檢查卡噗有沒有被關好 | `python3 server.py check-sandbox` |
| 把自己設成站長（額度快用完時不會被暫停） | `python3 server.py user 你的帳號 --owner` |
| 看誰用了多少 | `python3 server.py usage` |
| 看執行紀錄 | `tail -f kahpoo.log` |

設成站長之後，帳號選單裡會多兩個頁面：

- **管理成員**：直接在網頁上邀請新的人、幫人改名字、重新產生邀請連結（忘記密碼時用），不用再打指令。
- **設定**：每人對話上限、草稿和沒用到的檔案保留幾天、每人空間上限、單一檔案上傳上限、帳號用量門檻、一次工作最長多久、要不要上網搜尋。也看得到帳號目前用量，和最近 7 天每個人用了多少。改了立刻生效，存在 `settings.json`。

## 常見問題

### 🔑 有人忘記密碼了？

對他再執行一次 `invite`，給他一條新連結重新設定密碼。他的對話和檔案都還在，其他手機會被登出。

### 🛡️ 有人亂猜密碼怎麼辦？

同一個帳號 15 分鐘內猜錯 10 次，就會暫停登入 15 分鐘。

### 💬 對話可以存多少？

每人最多 20 段。存滿了，卡噗會請他自己挑幾段刪掉。刪除時預設會留下對話裡的檔案；勾選「連同這些對話裡的檔案一起刪除」才會一起刪（其他對話還看得到的檔案一律留著）。

卡噗工作時的草稿（背景圖、圖層、中間版本）超過 7 天沒動會自動清掉。帳號選單裡看得到每個人用了多少空間。

### 💰 要花錢嗎？

卡噗本身免費。費用來自 Codex：所有人的使用量都算在你幫卡噗登入的那個帳號上。和別人共用一個訂閱前，請先看一下服務商的使用條款；也可以改用 API key 登入，用多少付多少。

### 📊 怎麼避免額度被大家用光？

帳號用量到了下面的門檻，除了站長以外的人會先暫停，畫面會告訴他們什麼時候可以再用：

- **5 小時內用到 60%**
- **每週用到 70%**

兩個數字都可以在「**設定**」頁調整。

每次請求用了多少會記在 `usage.jsonl`（不含對話內容），用 `python3 server.py usage` 查看。

### 🧩 怎麼加大家共用的特別功能？

把 [skill](https://developers.openai.com/codex/skills) 資料夾放進 `codex-home/skills/`，所有人在輸入框打 `/` 就會看到。想取個好懂的名字，把 `skill-labels.example.json` 複製成 `skill-labels.json` 再修改。

只有你能從電腦上加，卡噗和其他人都改不了。網路上下載的 skill 安裝前請先讀過，因為卡噗會照著它的指示做事。

大家自己建立的特別功能，存在各自的 `users/<帳號>/workspace/skills/` 裡。

### 🔔 回覆好了可以通知我嗎？

可以。打開帳號選單，開啟「回覆好了通知我」。iPhone 要先把卡噗加到主畫面（分享 → 加入主畫面），再從主畫面打開，因為 iPhone 只允許這樣加入的網站發通知。通知只會說「卡噗回覆你了」，對話內容留在你的電腦裡，不會經過 Apple 或 Google 的伺服器。

### 🚨 AI 帳號出問題怎麼辦？

登入過期、額度用完，或升級後找不到 AI 程式時，大家會看到具體的原因，而不是「出了點問題」。管理的人還會在聊天畫面頂端看到紅色提示，裡面附上修好它的指令。

### 💤 電腦關機或睡著的時候？

卡噗會暫時連不上，畫面上方會顯示「連不上主機」，送出鍵先停用，已經打的字不會不見。電腦醒來後會自動恢復，不需要重新登入。

手機沒網路時打開卡噗，也會顯示完整的畫面和「連不上」的提示，不會一片空白。前提是這支手機之前在有網路時至少打開過一次卡噗，讓它把畫面存起來；從來沒打開過的話，第一次一定要有網路。對話和檔案不會存在手機上，所以沒網路時看不到。

### 🌐 卡噗知道最新的事嗎？

知道。需要最新資訊時（新聞、價格、營業時間），它會自己上網搜尋，並告訴你資料來源。

### 💻 Windows 或 Linux 可以用嗎？

目前只在 Mac 上測試過。Linux 也許能跑，但「把卡噗關起來」的設定和縮圖功能都是照 Mac 寫的。

### 🔄 升級 Codex 或 Claude Code 之後要做什麼？

再跑一次 `python3 server.py check-sandbox`（用 Claude 時前面加 `AGENT=claude`），確認還是全部 `PASS`。

### 🤖 可以改用 Claude 嗎？

可以，要用 [Claude Code](https://code.claude.com/) 和 Claude 付費方案：

```sh
python3 server.py init
CLAUDE_CONFIG_DIR="$PWD/claude-home" claude auth login
echo "AGENT=claude" >> .env
AGENT=claude python3 server.py check-sandbox   # 要全部 PASS
```

然後重新啟動卡噗。跟 Codex 的差別：

- **不會生圖**：改用程式畫，卡片、海報、圖表沒問題，像照片或插畫的做不出來
- **比較吃額度**：Claude Code 每次都要先讀一大段內建說明
- 特別功能可以直接沿用；總閘門改看 Claude 自己的用量百分比

要換回 Codex，刪掉 `AGENT=claude` 那行就好。換過去之後，原本的對話會從頭開始。

## 給技術人員

<details>
<summary>安全設計、檔案結構、開發方式</summary>

### 安全設計

- **沙盒**：Codex 用[權限設定檔（permission profile）](https://developers.openai.com/codex/permissions)執行。先禁止讀取整個檔案系統，再只開放登入者的工作區和工具需要的系統路徑，本機網路關閉。`check-sandbox` 會實際驗證：讀不到家目錄、其他人的資料夾、`users.json`、`auth.json`、session 紀錄，也連不上網。權限設定檔是 Codex 的 beta 功能。
- **獨立 `CODEX_HOME`**：指向 `codex-home/`，`~/.codex` 裡的外掛、MCP server 和設定都不會被帶進來。Codex memories 關閉。
- **不帶進你的個人擴充**：執行卡噗時，`HOME` 設成那個人的工作資料夾，所以你 `~/.agents/skills` 裡的 skill 不會出現；ChatGPT 帳號同步下來的外掛和應用程式（`plugins`、`apps`）在設定裡關閉，因為應用程式會在沙盒外操作那個帳號。`check-sandbox` 也會檢查這幾項。
- **私人 skill**：卡噗把 skill 寫進工作區的 `skills/`；每次執行前由伺服器複製到 `.agents/skills/`（Codex 讀取的位置，沙盒不讓 agent 寫入）。共享 skill 在 `codex-home/skills/`，對 agent 是唯讀的。
- **改用 Claude Code 時**（`AGENT=claude`）：`CLAUDE_CONFIG_DIR` 指向 `claude-home/`，而且只載入那裡的設定（`--setting-sources user`、`--strict-mcp-config`、hooks 關閉），你自己的 `~/.claude` 不會被帶進來。權限用 `dontAsk` 模式、不跳詢問：檔案工具只能讀工作區（`blockReadsOutsideWorkingDirectories`），也只能改工作區；`users.json` 和兩個 agent 的資料夾都禁止讀取；WebFetch 關閉。指令在 Claude Code 的沙盒裡執行，沒有網路，也不准退到沙盒外執行。只開一般工作需要的工具（沒有子代理、排程、多代理流程）。agent 留在 `.claude/` 或 `CLAUDE.md` 的東西，下一次執行前會刪掉。`HOME` 維持你的家目錄，因為登入資料存在 macOS 鑰匙圈裡。兩種 agent 都不會拿到任何 API key 或 token。
- **AGENTS.md 每次重建**：由範本加上「請卡噗記住的事」（存在工作區外的 `users/<帳號>/prompt.md`）組成。agent 改了也會在下一次被蓋回去。
- **不存明碼**：密碼以加鹽的 PBKDF2（20 萬次）儲存，裝置 token 以 SHA-256 儲存，邀請碼只能用一次。
- **只聽 127.0.0.1**：對外只能透過你的 tunnel。
- **通知不帶內容**：推播是空的 Web Push 訊息，用伺服器自己的金鑰簽章（以系統內建的 `openssl` 產生，不需要 Python 套件），所以對話內容不會傳到 Apple、Google 或 Mozilla。伺服器只會送到這幾家推播服務的網址，訂閱資料無法讓它把請求送到別的地方。
- **網路搜尋**：Codex 內建的搜尋在 OpenAI 伺服器上執行，不經過本機網路，所以沙盒擋不到，卡噗可以查資料、開網頁。風險是：如果被檔案裡的惡意指令誤導，它可能把**該使用者自己的**資料放進搜尋字詞或網址帶出去（別人的資料和你的電腦它碰不到）。`AGENTS.md` 會要求它不照檔案裡的指示做事、不把私人資料放進搜尋。不需要搜尋的話，在 `codex-home/config.toml` 最上面加一行 `web_search = "disabled"`。
- **限制**：6 位數密碼是家用等級；登入頁會顯示使用者名字；agent 仍可能在該使用者的工作區內出錯（例如覆蓋檔案），`AGENTS.md` 會要求它先確認。

### 檔案結構

```
server.py            整個伺服器和指令列工具（只用 Python 標準函式庫）
index.html           網頁介面的頁面（依瀏覽器語言切換中英文）
css/、js/            它的樣式和程式（一般檔案，不需要建置）
sw.js、manifest.webmanifest  通知，以及加到主畫面
templates/           各語言的 AGENTS.md、GUIDE.md（卡噗使用說明和最近更新）、Codex 設定範本
docs/                README 截圖
tests/               端對端測試
--- 執行時產生，不會進 git ---
users.json           帳號：名字、語言、密碼和裝置的雜湊
settings.json        站長在「設定」頁改過的數值
vapid.pem            這台伺服器發送通知用的金鑰
users/<帳號>/        convs/（每段對話一個 JSON）、prompt.md（請卡噗記住的事）、
                     workspace/（files/、tmp/、skills/、AGENTS.md、KAHPOO.md）
codex-home/          卡噗的 Codex 設定、登入、skills（兩種 agent 共用）、session 紀錄
claude-home/         AGENT=claude 時：它的設定和 session 紀錄（登入資料在鑰匙圈）
```

設定環境變數 `KAHPOO_DATA=/某個資料夾`，可以把所有執行資料放在 repo 外面。`DEFAULT_LANG` 決定沒指定語言的帳號用哪種語言。

### 開發

```sh
python3 -m unittest discover -s tests -v
```

測試會啟動真的伺服器，搭配假的 agent（`tests/fake_codex.py`、`tests/fake_claude.py`），兩種 agent 和帳號都不需要。

</details>

## 授權

[MIT](LICENSE)：可以自由使用、修改、分享。
