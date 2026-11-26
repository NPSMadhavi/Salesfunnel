# Hexachem Application B - Deployment & Operational Guide

## 1. Production Architecture Overview
Hexachem Application B is designed to run in a containerized environment (e.g. Kubernetes, AWS ECS, GCP Cloud Run) connected to a managed PostgreSQL database (AWS RDS / GCP Cloud SQL).

```
   [ Application A: BrutallyHired ]
                 |
        (Signed Webhook HTTPS)
                 v
       [ Ingress / NGINX / Cloudflare ]
        /                            \
       v                              v
[ Frontend: React/Vite (Port 80/443) ]   [ Backend: Node/Express (Port 5000) ]
                                              |
                                      +-------+-------+
                                      |               |
                                      v               v
                           [ PostgreSQL 16+ ]   [ Object Storage (S3) ]
```

---

## 2. Environment Variables Configuration

### Backend (`Backend/.env`)
| Variable | Description | Production Example |
|---|---|---|
| `PORT` | Node server listening port | `5000` |
| `NODE_ENV` | Application environment | `production` |
| `DATABASE_URL` | PostgreSQL connection string with SSL | `postgresql://hexachem_admin:SECURE_PASS@rds-postgres.internal:5432/hexachem_b2b?schema=public&sslmode=require` |
| `USE_POSTGRES` | Flag to use PostgreSQL client | `true` |
| `JWT_SECRET` | 256-bit cryptographic secret for tokens | `a6b8c4d2e8f192837465...` |
| `JWT_EXPIRES_IN` | Token expiration duration | `24h` |
| `APP_A_WEBHOOK_SECRET` | Shared secret key for Application A HMAC verification | `hexachem_app_a_shared_secret_signature_key` |
| `ENABLE_LOCAL_STORAGE` | File storage mode (`true` or `false` for S3) | `false` |
| `STORAGE_DIR` | Local uploads directory | `./uploads` |
| `S3_BUCKET_NAME` | Private S3 bucket for documents & PODs | `hexachem-sales-documents-prod` |

### Frontend (`Frontend/.env`)
| Variable | Description | Production Example |
|---|---|---|
| `VITE_API_URL` | Backend API gateway URL | `https://api.hexachem-sales.com/api` |

---

## 3. Production Build & Deployment Steps

### 3.1 Backend Build
```bash
cd Backend
npm install --omit=dev
npx prisma generate
npm run build
# Starts production server: node dist/server.js
npm start
```

### 3.2 Frontend Build
```bash
cd Frontend
npm install
npm run build
# Generates optimized static assets in Frontend/dist
# Serve Frontend/dist via NGINX or static web CDN
```

### 3.3 Database Migrations
```bash
cd Backend
npx prisma migrate deploy
```

---

## 4. Database Backup & Disaster Recovery

### 4.1 Daily Automated Backup Script (PostgreSQL `pg_dump`)
```bash
#!/bin/bash
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="/var/backups/hexachem_db"
DB_NAME="hexachem_sales"
DB_USER="hexachem_admin"
DB_HOST="localhost"

mkdir -p $BACKUP_DIR
echo "Starting PostgreSQL backup for $DB_NAME..."

PGPASSWORD="$DB_PASSWORD" pg_dump -h $DB_HOST -U $DB_USER -F c -b -v -f "$BACKUP_DIR/hexachem_backup_$TIMESTAMP.dump" $DB_NAME

# Encrypt and sync to offsite S3 archive
aws s3 cp "$BACKUP_DIR/hexachem_backup_$TIMESTAMP.dump" s3://hexachem-backups-vault/postgres/ --sse aws:kms

# Retention: purge local backups older than 7 days
find $BACKUP_DIR -type f -name "*.dump" -mtime +7 -delete
echo "Backup complete: $BACKUP_DIR/hexachem_backup_$TIMESTAMP.dump"
```

### 4.2 Point-In-Time Restoration Procedure
In the event of a disaster or data corruption:
```bash
# 1. Stop backend application to prevent write conflicts
kubectl scale deployment hexachem-backend --replicas=0

# 2. Terminate existing active connections to the database
psql -U hexachem_admin -h localhost -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'hexachem_sales';"

# 3. Drop and recreate clean database
dropdb -h localhost -U hexachem_admin hexachem_sales
createdb -h localhost -U hexachem_admin hexachem_sales

# 4. Restore from verified snapshot
pg_restore -h localhost -U hexachem_admin -d hexachem_sales -v "/var/backups/hexachem_db/hexachem_backup_TARGET.dump"

# 5. Verify integrity and restart backend application
kubectl scale deployment hexachem-backend --replicas=3
```
