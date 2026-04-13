# Playwright メモ

## 実行

- 全テスト: `npm test`
- 保存異常系のみ: `npm run test:abnormal`
- 個別実行: `npm test -- tests/design-doc-and-rail.spec.js`

## 前提

- `playwright.config.js` で `app/server.exe 8000` を起動
- ベースURLは `http://127.0.0.1:8000`

## 現在の主な確認対象

- 初期表示
- 保存整合性の異常系
- 設計書URL保存と再読込
- サイド追従アクションの表示
