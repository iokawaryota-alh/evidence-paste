# ディレクトリ構成

このリポジトリは、アプリ本体と検証資産を明確に分離しています。

- `app/`
  - アプリ本体
  - 画面、状態管理、画像保存、ZIP出力、画像編集を含む
- `playwright/`
  - Playwright の確認シナリオと自動テスト
  - スモーク確認、保存異常系、UI回帰確認を配置
- `APP_OVERVIEW.md`
  - アプリの目的、構成、保存モデル、現在の改善点
- `VERIFICATION_REPORT.md`
  - 実行確認とテスト結果の記録

## 起動

- アプリ起動: `app/start_tool.bat`
- 直接起動: `cd app && .\server.exe 8000`

ブラウザで `http://127.0.0.1:8000/index.html` を開きます。

## 主な機能

- プロジェクト単位でテストケースとエビデンスを管理
- 画像貼り付け、ファイル選択、ドラッグ&ドロップ
- 取得日時スタンプ付きエビデンス生成
- 一覧用サムネイルと詳細用フル画像の分離
- コメント、メモ、テストケース名の保存
- 設計書URLの保存とワンクリック遷移
- サイド追従のクイックアクション
  - テストケースをまとめて追加
  - データを保存
  - 全ての画像をZIP保存
  - タイプスタンプなしでダウンロード

## Playwright

- シナリオ一覧: `playwright/SCENARIOS.md`
- 実行メモ: `playwright/README.md`
- 全テスト: `cd playwright && npm test`
- 保存異常系のみ: `cd playwright && npm run test:abnormal`
