import logging
import csv
import io
from contextlib import asynccontextmanager
from datetime import date
from typing import List, Optional # <--- ここに Optional を追加

from fastapi import Query, WebSocket, WebSocketDisconnect, BackgroundTasks # WebSocket関連・BackgroundTasksを追加
from fastapi import FastAPI, Depends, HTTPException, status, Query # Queryを追加
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

import json # JSONを扱うため
from . import crud, models, schemas, auth, middleware
from .websockets import manager # 作成したConnectionManagerをインポート
from .database import get_db, engine
from .auth import require_parent, require_teacher
from . import admin # adminルーターをインポート
from . import api # 新しいapiルーターをインポート

logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("アプリケーションが起動します...")
    yield
    logger.info("アプリケーションがシャットダウンします。")

app = FastAPI(
    title="学校向け欠席・遅刻連絡アプリ API",
    description="保護者からの欠席・遅刻連絡を管理するためのAPIです。",
    version="0.1.0",
    lifespan=lifespan
)

app.add_middleware(middleware.SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://localhost"], # HTTPSに限定
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(admin.router) # adminルーターを追加
app.include_router(api.router) # apiルーターを追加

# main.py のAPIエンドポイント定義の末尾あたりに、新しいエンドポイントを追加
@app.websocket("/ws/{client_id}")
async def websocket_endpoint(websocket: WebSocket, client_id: str):
    """
    教員クライアントからのWebSocket接続を処理する
    """
    await manager.connect(websocket)
    logger.info(f"新しいWebSocketクライアントが接続しました: {client_id}")
    try:
        while True:
            # クライアントからのメッセージを待つ (今回は使わないが一応実装)
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
        logger.info(f"WebSocketクライアントが切断しました: {client_id}")

@app.get("/api/status", tags=["Status"], summary="APIステータス確認")
def get_status():
    return {"status": "ok"}

# `create_absence_report` 関数をこれで置き換える
@app.post("/api/reports", response_model=schemas.Report, status_code=status.HTTP_201_CREATED, tags=["Reports (for Parents)"])
async def create_absence_report( # <--- async def に変更
    report: schemas.ReportCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_parent: models.Parent = Depends(require_parent)
):
    """保護者が欠席・遅刻の報告を新規作成し、教員にリアルタイムで通知します。"""

    # データベースへの保存処理は同期的でもOK
    new_report = crud.create_report(db=db, report=report, parent_id=current_parent.id)
    
    # Pydanticモデルをシリアライズ
    report_schema = schemas.Report.from_orm(new_report)
    report_json_str = report_schema.model_dump_json()

    # manager.broadcast は非同期関数なので、それを直接バックグラウンドタスクとして追加する
    background_tasks.add_task(manager.broadcast, report_json_str)
    
    return new_report

@app.get("/api/reports/my-history", response_model=List[schemas.Report], tags=["Reports (for Parents)"])
def read_my_reports(db: Session = Depends(get_db), current_parent: models.Parent = Depends(require_parent)):
    reports = crud.get_reports_by_parent(db, parent_id=current_parent.id)
    return reports

# `/api/reports/class/{class_id}` を以下のエンドポイントに置き換える
@app.get("/api/reports", response_model=List[schemas.Report], tags=["Reports (for Teachers)"])
def read_reports_with_filters(
    class_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    status: Optional[models.StatusEnum] = None,
    reason_category: Optional[models.ReasonCategoryEnum] = None, # <-- reason_category を引数に追加
    db: Session = Depends(get_db),
    current_teacher: models.Teacher = Depends(require_teacher)
):
    #【要認証: 教員】複数の条件で欠席・遅刻一覧をフィルタリングして取得
    reports = crud.get_reports(db, class_id=class_id, start_date=start_date, end_date=end_date, status=status,reason_category=reason_category)
    return reports

@app.put("/api/reports/{report_id}/confirm", response_model=schemas.Report, tags=["Reports (for Teachers)"])
def confirm_report(
    report_id: int,
    report_status: schemas.ReportUpdateStatus,
    db: Session = Depends(get_db),
    current_teacher: models.Teacher = Depends(require_teacher)
):
    db_report = crud.update_report_status(db, report_id=report_id, status=report_status.status, teacher_id=current_teacher.id)
    if db_report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    logger.info(f"教員(ID:{current_teacher.id})がレポート(ID:{report_id})の状態を「{report_status.status}」に更新しました。")
    return db_report

# CSV出力API `/api/reports/export` を修正
@app.get("/api/reports/export", tags=["Data Export"])
def export_reports_to_csv(
    class_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    status: Optional[models.StatusEnum] = None,
    reason_category: Optional[models.ReasonCategoryEnum] = None, # <-- reason_category を引数に追加
    db: Session = Depends(get_db), 
    current_teacher: models.Teacher = Depends(require_teacher)
):
    """【要認証: 教員】フィルタリングされた欠席・遅刻データをCSV形式でエクスポート"""    
    reports = crud.get_reports(db, class_id=class_id, start_date=start_date, end_date=end_date, status=status, reason_category=reason_category)
    
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["報告ID", "報告日時", "生徒名", "クラス", "学年", "対象日", "種別", "理由", "詳細", "ステータス"])
    for report in reports:
        writer.writerow([
            report.id, report.reported_at.strftime('%Y-%m-%d %H:%M'), report.student.name,
            report.student.class_.class_name, report.student.class_.grade,
            report.absence_date, report.absence_type.value, report.reason_category.value,
            report.reason_detail, report.status.value
        ])
    output.seek(0)
    filename = f"reports_{date.today()}.csv"
    headers = {"Content-Disposition": f"attachment; filename={filename}"}
    return StreamingResponse(output, media_type="text/csv", headers=headers)
