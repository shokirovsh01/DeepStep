import tkinter as tk
from tkinter import ttk, messagebox
from pathlib import Path
import re, secrets, smtplib, ssl
from email.message import EmailMessage

env = Path(__file__).resolve().with_name(".env")
root = tk.Tk()
root.title("DeepStep · Gmail")
root.attributes("-topmost", True)
box = ttk.Frame(root, padding=24)
box.pack()
ttk.Label(box,text="Подключение Gmail к DeepStep",font=("Segoe UI",15,"bold")).pack(anchor="w")
def field(title, secret=False):
    ttk.Label(box,text=title).pack(anchor="w",pady=(14,4))
    item=ttk.Entry(box,width=48,show="*" if secret else "")
    item.pack(fill="x")
    return item
mail=field("Gmail, для которого ты создал пароль приложения")
password=field("Пароль приложения Google · 16 символов",True)
ttk.Label(box,text="Тестовое письмо придёт на этот же Gmail.").pack(anchor="w",pady=10)
status=tk.StringVar()
def send():
    user=mail.get().strip().lower()
    key="".join(password.get().split())
    if not re.fullmatch(r"[a-z0-9.]+@gmail\.com",user):
        return status.set("Введи адрес целиком, включая @gmail.com")
    if not re.fullmatch("[A-Za-z0-9]{16}",key):
        return status.set("Нужны 16 символов пароля приложения Google.")
    token=secrets.token_hex(4)
    msg=EmailMessage()
    msg["Subject"]="DeepStep · Проверка почты"
    msg["From"]=msg["To"]=user
    msg.set_content("Код проверки DeepStep — "+token)
    status.set("Отправляю письмо…")
    root.update_idletasks()
    try:
        with smtplib.SMTP("smtp.gmail.com",587,timeout=12) as smtp:
            smtp.starttls(context=ssl.create_default_context())
            smtp.login(user,key)
            smtp.send_message(msg)
    except smtplib.SMTPAuthenticationError:
        return status.set("Google отклонил вход. Проверь адрес и пароль приложения.")
    except (OSError,smtplib.SMTPException):
        return status.set("Ошибка соединения или отправки. Попробуй ещё раз.")
    for item in (mail,password,button):
        item.configure(state="disabled")
    status.set("Проверь входящие и спам. Тема письма — DeepStep · Проверка почты.")
    code=field("Введи код из письма только в это окно")
    code.focus_set()
    def save():
        if code.get().strip().lower()!=token:
            return status.set("Код не совпал. Попробуй ещё раз.")
        try:
            if re.search(r"(?m)^\s*(?:export\s+)?DEEPSTEP_(SMTP_|LOCAL_MAIL_DIR|FROM_EMAIL)",env.read_text("utf8")):
                return status.set("В файле уже есть настройки почты. Они сохранены без изменений.")
            with env.open("a",encoding="utf8") as f:
                f.write(f"\nDEEPSTEP_SMTP_HOST=smtp.gmail.com\nDEEPSTEP_SMTP_PORT=587\nDEEPSTEP_SMTP_USER={user}\nDEEPSTEP_SMTP_PASSWORD={key}\n")
        except OSError:
            return status.set("Не удалось сохранить файл .env")
        messagebox.showinfo("DeepStep","Код подтверждён. Настройки сохранены локально.",parent=root)
        root.destroy()
    ttk.Button(box,text="Подтвердить и сохранить локально в .env",command=save).pack(pady=10)
button=ttk.Button(box,text="Отправить код на мой Gmail",command=send)
button.pack(fill="x")
ttk.Label(box,textvariable=status,wraplength=360).pack(pady=6)
mail.focus_set()
root.mainloop()
