# ADR-0068: MariaDB の取引は READ COMMITTED で動かす

- 日付: 2026-12-21
- 状態: 承認（task #1387。雛形 fastapitemplate の ADR-0113、kyon/lockbox の ADR-0118 と同じ直し）

## 文脈

InnoDB の既定の REPEATABLE READ では、取引の最初の読み取りで写し（スナップショット）が決まり、その後の普通の
`SELECT` も写しから読む。要求は認可の確かめで先に利用者や家族を読むので、要求の途中で別の要求が確定した変更は見えない。

- MariaDB 10.11（本番はいまこれ）ではエラーにならず、鍵を取ったあとの普通の `SELECT` が古い版を返す（読んで確かめてから書く処理が、古い版と照らして通る）。
- MariaDB 11.6 から（13 系を含む。`innodb_snapshot_isolation` が既定で有効）は、写しの後に別の取引が変えた行を
  `UPDATE`・`DELETE`・`SELECT ... FOR UPDATE` で触ると、エラー 1020 で取引ごと取り消され、500 になる。

rewardpointsweb で当てはまる所:

- ポイントの記録（`SqlPointTransactionRepository`）は、同じ冪等キーの記録が同時に来たとき、負けた側が一意制約の違反を拾って
  **相手が確定した行を読み直す**作り。REPEATABLE READ では読み直しが写しから読むので、相手の行が見えない。
- ガチャ（`SqlGachaRepository.lock_ledger_balance`）は台帳の行の鍵を取ってから残高を数える。鍵を取る読み取り（`FOR UPDATE`）は
  最新を読むが、MariaDB 13 では鍵を取る時点で 1020 になりうる。

## 決定

MariaDB / MySQL のエンジンは `isolation_level="READ COMMITTED"` で作る（`shared/kernel/database/db.py` の `engine_options`）。
SQLite（試験）は今までどおり。自前でエンジンを作る所は移行（`migrations/env.py`）だけで、ほかは同じエンジンを使う
（ログの書き込み・設定の読み取り・SSO の利用者の突き合わせ）。

## 理由

- 書く文と、鍵を取ったあとの読み取りが、確定済みの最新を相手にする。条件付きの `UPDATE` は最新の行で条件を見直し、
  一意制約で負けた側の読み直しは相手の行を読める。行の鍵による順番待ちはそのまま効く。
- 1020 を拾ってやり直す案・`innodb_snapshot_isolation` を切る案は採らない（雛形 ADR-0113 と同じ理由。要求の副作用でやり直しの境目が作れない／10.11 の「古い版が読める」に戻るだけ）。
- 1 つの取引の中で「同じものを 2 回読んで同じ結果」を前提にした処理は無い（台帳の明細・集計は 1 文で読む）。

## 影響

- 期限切れの行の掃除（ADR-0067）は今のまま。
- REPEATABLE READ の隙間の鍵（gap lock）は取らなくなる。ガチャは先に台帳の行の鍵を取るので順番待ちは変わらない。冪等キーの重なりは一意制約が止める。
