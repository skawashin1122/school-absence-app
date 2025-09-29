import os
from fastapi_mail import FastMail, MessageSchema, ConnectionConfig
from pydantic import EmailStr
from typing import List

# .envファイルから環境変数を読み込む
conf = ConnectionConfig(
    MAIL_USERNAME="apikey", # SendGridの場合は固定で "apikey"
    MAIL_PASSWORD=os.getenv("SENDGRID_API_KEY"),
    MAIL_FROM=os.getenv("SENDER_EMAIL"), # EmailStr() の呼び出しを削除
    MAIL_PORT=587,
    MAIL_SERVER="smtp.sendgrid.net",
    MAIL_STARTTLS=True,
    MAIL_SSL_TLS=False,
    USE_CREDENTIALS=True
)

fm = FastMail(conf)

async def send_reset_password_email(recipient_email: EmailStr, reset_link: str):
    """パスワードリセット用のメールを送信する"""
    
    html_content = f"""
    <html>
    <body>
        <h2>パスワードリセットのご案内</h2>
        <p>以下のリンクをクリックして、パスワードを再設定してください。このリンクの有効期限は15分です。</p>
        <p><a href="{reset_link}">{reset_link}</a></p>
        <p>もしこのメールにお心当たりがない場合は、無視してください。</p>
    </body>
    </html>
    """

    message = MessageSchema(
        subject="[学校連絡アプリ] パスワードのリセット",
        recipients=[recipient_email],
        body=html_content,
        subtype="html"
    )
    
    await fm.send_message(message)