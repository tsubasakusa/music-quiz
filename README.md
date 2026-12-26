# 年代歌牌（music-quiz.chouna.app）

聽一首歌，猜歌名和原唱，再把它排進正確的年代。[chouna.app](https://chouna.app) 的子網站。

## 規則

- 開局隨機翻開一張歌牌，並有兩枚代幣。
- 歌名**和**原唱都猜中，得到一枚代幣。合唱曲要寫出每一位歌手，順序不拘。花一枚代幣可以換一首歌（猜之前才能換）。
- 把歌排進序列：排對就留下，排錯就棄掉。同年放前後都算對。
- 排滿十張獲勝。歌單用完還沒滿十張，這局就結束。

## 開發

```sh
npm install
echo "ADMIN_KEY=自己取一個" > .dev.vars
npm run db:local   # 建立本機資料表
npm run dev        # 開 http://localhost:8787，後台在 /admin
npm test
npm run typecheck
```

**請用 `localhost`，不要用 `127.0.0.1`**：唱片公司的影片在 IP 網址下會拒絕播放（錯誤 150）。

第一次使用時，到後台「匯入」選 `seed/sample-songs.csv`，就有四份示範歌單。

## 架構

Cloudflare Workers + D1，前端是不需要 build 的 HTML / CSS / ES modules。

| 位置 | 內容 |
| --- | --- |
| `src/index.ts` | API 路由與後台驗證 |
| `src/game.ts`、`src/admin.ts` | 玩家與後台的 API |
| `src/match.ts` | 歌名、歌手的寬鬆比對（合唱要寫出每一位，順序不拘） |
| `src/artists.ts` | 歌手的中英文別名，套用在所有歌曲 |
| `src/songs.ts` | 歌曲驗證與匯入解析 |
| `public/js/rules.js` | 遊戲規則 |
| `public/js/game.js` | 遊戲流程與畫面 |
| `public/js/player.js`、`fx.js` | YouTube 播放器、煙火與乾冰 |
| `public/skins/` | 卡片風格 |

### 換卡片風格

目前用 `festival.css`（森林音樂祭），另有 `classic.css`（撲克牌）。複製其中一個改樣式，再把 `index.html` 的 `<link>` 指過去。卡片的 HTML 結構寫在 `classic.css` 開頭。

## 匯入格式

CSV，或直接從試算表複製貼上。前四欄必填；有標題列時順序不拘。

```csv
youtube,歌名,歌手,年代,主題,開始秒數,歌名別名,歌手別名
https://youtu.be/DYptgVvkVLQ,晴天,周杰倫,2003,華語流行|情歌,0:30,Sunny Day,Jay Chou|周董
```

`主題` 就是歌單名稱，不存在會自動建立。同一支影片再次匯入會更新。有些影片禁止嵌入，新增時可以用「試播」確認；遊戲中遇到會免費換一首。

## 部署

```sh
npx wrangler d1 create music-quiz      # 把 database_id 填進 wrangler.jsonc
npm run db:remote
npm run deploy
npx wrangler secret put ADMIN_KEY      # 後台的登入金鑰，請用夠長的隨機字串
```
