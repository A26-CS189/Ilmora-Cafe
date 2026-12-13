# Template Dockerfile untuk backend-ai (Python + FastAPI)
# Aktif setelah requirements.txt dan app/main.py diinisialisasi pada fase AI (Fase 2).
FROM python:3.12-slim
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
