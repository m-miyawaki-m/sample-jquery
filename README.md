# sample-jquery（Playwright 練習用 業務画面サンプル）

Playwright の練習用に、業務システムを模した小さな Web アプリです。

- **jQuery + iframe 構成**：どのページも「上にヘッダー、その下を左右2つの iframe に分割」した形です。左の iframe がメニュー、右の iframe が業務画面です。
- ポータルの左メニューで業務（受注管理など）を押すと、その下に画面の選択肢が開きます。選択肢を押すと、同じ構成（ヘッダー＋左右 iframe）の業務ページへ遷移します。
- 受注管理は **検索 → 一覧 → 詳細** の3画面。詳細から一覧・検索へ戻れます（検索条件は引き継がれます）。
- **自作の確認ダイアログ**：詳細画面の「更新」で表示 → OK／キャンセル。
- **ヘッダー認証**：全リクエストで特定のリクエストヘッダーが必須。無ければ 403「ヘッダーが未設定です」画面。
- 依存は **jQuery のみ**。サーバーは Node 標準の `http` だけで書いています（Express 等なし、CDN なし）。

## 必要なもの

- Node.js 18 以上

## 起動方法

```bash
npm install
npm start
```

`http://127.0.0.1:3000/` で起動します。ヘッダーを付けずにアクセスすると 403 になります（次の「ヘッダー設定方法」を参照）。

### 環境変数

| 変数名 | 既定値 | 説明 |
| --- | --- | --- |
| `AUTH_HEADER_NAME` | `X-Auth-User` | 必須にするリクエストヘッダー名（大文字小文字は区別しません） |
| `AUTH_HEADER_VALUE` | （空） | 期待する値。**空なら値は何でも可**（空文字以外）。指定すると完全一致のみ許可 |
| `PORT` | `3000` | 待ち受けポート |
| `HOST` | `127.0.0.1` | 待ち受けアドレス。他の端末から見る場合は `0.0.0.0` |

```bash
# 例：ヘッダー名と値を変えて起動
AUTH_HEADER_NAME=X-Employee-Id AUTH_HEADER_VALUE=E0001 PORT=8080 npm start
```

Windows（PowerShell）の場合：

```powershell
$env:AUTH_HEADER_NAME="X-Employee-Id"; $env:AUTH_HEADER_VALUE="E0001"; npm start
```

## ヘッダー設定方法

### ブラウザ（ModHeader）

1. Chrome / Edge / Firefox に拡張機能 **ModHeader** を入れる。
2. ModHeader を開き、**Request headers** に次を追加して有効にする。
   - Name：`X-Auth-User`（`AUTH_HEADER_NAME` を変えた場合はその名前）
   - Value：任意の値（例 `taro`。`AUTH_HEADER_VALUE` を指定した場合はその値）
3. 必要なら URL フィルターで `http://127.0.0.1:3000/*` などに限定する。
4. `http://127.0.0.1:3000/` を再読み込みすると画面が表示され、右上に「ログインユーザー：taro」と出ます（ポータル →「システム」→「ヘッダー確認」でも確認できます）。

iframe 内の画面や jQuery、API へのリクエストにもヘッダーが付くので、ModHeader を有効にしたままにしてください。

### Playwright（extraHTTPHeaders）

`playwright.config.ts` で全テストに付ける場合：

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  use: {
    baseURL: 'http://127.0.0.1:3000',
    extraHTTPHeaders: { 'X-Auth-User': 'taro' },
  },
  webServer: {
    command: 'npm start',
    url: 'http://127.0.0.1:3000/',
    reuseExistingServer: true,
  },
});
```

> `webServer.url` の起動確認は 2xx〜403 を「起動済み」とみなすので、ヘッダー無しの 403 でも待ち合わせできます。

テスト内でコンテキストごとに付ける場合：

```ts
const context = await browser.newContext({ extraHTTPHeaders: { 'X-Auth-User': 'taro' } });
```

テスト例（iframe 内の操作は `frameLocator` を使います。左が `#menu-frame`、右が `#content-frame`）：

```ts
import { test, expect } from '@playwright/test';

test('ポータル → 受注検索 → 一覧 → 詳細 → 更新', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#login-user-name')).toHaveText('taro');

  // 左 iframe：業務を開いて、画面の選択肢を押す
  const menu = page.frameLocator('#menu-frame');
  await menu.getByRole('button', { name: '受注管理' }).click();
  await menu.getByRole('link', { name: '受注検索' }).click();
  await expect(page).toHaveURL(/\/order\.html/);

  // 右 iframe：業務画面
  const frame = page.frameLocator('#content-frame');
  await frame.getByLabel('キーワード').fill('アオバ');
  await frame.getByLabel('区分').selectOption('software');
  await frame.getByRole('button', { name: '検索' }).click();
  await expect(frame.locator('#result-count')).toHaveText('1 件');

  await frame.getByRole('button', { name: 'ORD-2026-014 の詳細' }).click();
  await frame.getByLabel('ステータス').selectOption('done');
  await frame.getByRole('button', { name: '更新' }).click();
  await expect(frame.getByRole('dialog')).toBeVisible();
  await frame.getByRole('button', { name: 'OK' }).click();
  await expect(frame.getByRole('dialog')).toBeHidden();
  await expect(frame.locator('#message')).toHaveText('更新しました。');
});

test.describe('ヘッダー無し', () => {
  // このブロックだけヘッダーを外す
  test.use({ extraHTTPHeaders: {} });

  test('403 と「ヘッダーが未設定です」画面', async ({ page }) => {
    const res = await page.goto('/');
    expect(res?.status()).toBe(403);
    await expect(page.getByRole('heading', { name: '403 ヘッダーが未設定です' })).toBeVisible();
  });
});
```

### curl で確認

```bash
curl -i http://127.0.0.1:3000/                       # 403
curl -i -H "X-Auth-User: taro" http://127.0.0.1:3000/ # 200
```

## 画面遷移図

### ページ（ブラウザのアドレスが変わる遷移）

どのページも「ヘッダー ＋ 左 iframe（メニュー）＋ 右 iframe（業務画面）」の構成です。

```mermaid
flowchart LR
    F["403 ヘッダーが未設定です"]
    P["ポータル /<br/>左: portal-menu / 右: home"]
    O["受注管理 /order.html<br/>左: order-menu / 右: 業務画面"]
    Y["システム /system.html<br/>左: system-menu / 右: header-info"]

    P -. ヘッダー無し .-> F
    P -->|"左メニュー：受注管理 ▶ 受注検索"| O
    P -->|"左メニュー：受注管理 ▶ 受注一覧（全件）"| O
    P -->|"左メニュー：システム ▶ ヘッダー確認"| Y
    O -->|"ポータルへ戻る／タイトル"| P
    Y -->|"ポータルへ戻る／タイトル"| P
```

### 受注管理ページ内（右 iframe の中で切り替わる遷移）

```mermaid
flowchart LR
    S["検索 search.html"]
    L["一覧 list.html"]
    D["詳細 detail.html"]
    M{{"確認ダイアログ"}}

    S -->|"検索ボタン"| L
    L -->|"詳細ボタン"| D
    L -->|"検索条件に戻る"| S
    D -->|"一覧へ戻る"| L
    D -->|"検索へ戻る"| S
    D -->|"更新ボタン"| M
    M -->|"OK：更新して「更新しました。」"| D
    M -->|"キャンセル：閉じる"| D
```

左メニューの「受注検索」「受注一覧（全件）」からも右 iframe の画面を切り替えられます（表示中の項目は `aria-current="page"`）。
`/order.html?screen=list` のように `screen` を付けると、右 iframe の初期画面を指定できます。
検索条件は URL のクエリ（`?keyword=&category=&status=`）で引き継ぎます。

## 画面と主な要素（locator 練習用）

### 共通（ポータル／受注管理／システムの各ページ）

| 要素 | id | 備考 |
| --- | --- | --- |
| タイトル（ポータルへのリンク） | `portal-link` | |
| ページ名 | `page-name` | 「ポータル」「受注管理」「システム」 |
| ログインユーザー表示 | `login-user-name` | 送ったヘッダーの値 |
| 左 iframe（メニュー） | `menu-frame` | `name="menu-frame"`、`title="メニュー"` |
| 右 iframe（業務画面） | `content-frame` | `name="content-frame"`、`title="業務画面"` |

### ポータルの左メニュー `/menu/portal-menu.html`

| 要素 | id | 備考 |
| --- | --- | --- |
| 業務ボタン：受注管理 | `menu-order` | 押すと選択肢が開く（`aria-expanded`） |
| 選択肢：受注検索 | `menu-order-search` | `/order.html?screen=search` へ |
| 選択肢：受注一覧（全件） | `menu-order-list` | `/order.html?screen=list` へ |
| 業務ボタン：システム | `menu-system` | |
| 選択肢：ヘッダー確認 | `menu-system-header` | `/system.html?screen=header-info` へ |

### 受注管理の左メニュー `/menu/order-menu.html`

| 要素 | id | 備考 |
| --- | --- | --- |
| 受注検索 | `menu-search` | 右 iframe に表示 |
| 受注一覧（全件） | `menu-list` | 右 iframe に表示 |
| ポータルへ戻る | `menu-back-portal` | ページ全体を遷移 |

### 検索 `/screens/search.html`

| 要素 | id / name | label |
| --- | --- | --- |
| テキスト入力 | `keyword` | キーワード（受注番号・顧客名の部分一致） |
| プルダウン | `category` | 区分（すべて／ハードウェア／ソフトウェア／サービス） |
| プルダウン | `status` | ステータス（すべて／受付／対応中／完了／キャンセル） |
| ボタン | `search-button` | 検索 |
| ボタン | `clear-button` | クリア |

### 一覧 `/screens/list.html`

| 要素 | id | 備考 |
| --- | --- | --- |
| 検索条件 | `condition-text` | |
| 件数 | `result-count` | 「N 件」 |
| 一覧表 | `result-table` | 行は `row-{id}`、セルは `.code` `.customer` `.status` など |
| 詳細ボタン | `detail-button-{id}` | アクセシブルネーム「ORD-2026-xxx の詳細」 |
| 0件メッセージ | `no-result` | 該当なしのときだけ表示 |
| ボタン | `back-to-search-button` | 検索条件に戻る |

### ヘッダー確認 `/screens/header-info.html`

| 要素 | id |
| --- | --- |
| ヘッダー名 | `header-name` |
| 値 | `header-value` |

### 詳細 `/screens/detail.html?id=1`

| 要素 | id / name | 備考 |
| --- | --- | --- |
| 表示項目 | `detail-code` `detail-customer` など | |
| プルダウン | `detail-status` / `status` | label「ステータス」 |
| テキスト入力 | `detail-memo` / `memo` | label「メモ」 |
| ボタン | `update-button` | 更新（確認ダイアログを表示） |
| ボタン | `back-to-list-button` | 一覧へ戻る |
| ボタン | `back-to-search-button` | 検索へ戻る |
| 確認ダイアログ | `confirm-dialog` | `role="dialog"`、`hidden` 属性で表示切替 |
| ダイアログの OK／キャンセル | `confirm-ok-button` / `confirm-cancel-button` | Esc キーでもキャンセル |
| メッセージ | `message` | 「更新しました。」「更新をキャンセルしました。」 |

## API（参考）

すべて認証ヘッダーが必要です（無いと 403 の JSON）。

| メソッド | パス | 説明 |
| --- | --- | --- |
| GET | `/api/me` | 受け取ったヘッダー値 |
| GET | `/api/items?keyword=&category=&status=` | 一覧（条件で絞り込み） |
| GET | `/api/items/{id}` | 1件取得 |
| POST | `/api/items/{id}` | `{"status","memo"}` を更新（メモリ上のみ。再起動で元に戻る） |

ダミーデータは `data/items.json`（16件）です。

## ファイル構成

```
server.js            Node 標準 http による静的配信＋ヘッダーチェック＋API
data/items.json      ダミーデータ
public/index.html    ポータル（ヘッダー＋左右 iframe）
public/order.html    受注管理ページ（ヘッダー＋左右 iframe）
public/system.html   システムページ（ヘッダー＋左右 iframe）
public/menu/         左 iframe のメニュー
public/screens/      右 iframe の画面（ホーム・検索・一覧・詳細・ヘッダー確認）
public/js/shell.js   ヘッダー＋左右 iframe ページの共通処理
public/js/common.js  業務画面の共通処理（ラベル定義、確認ダイアログ）
public/css/style.css スタイル
```

jQuery は `node_modules/jquery/dist/jquery.min.js` を `/vendor/jquery.min.js` として配信しています。
