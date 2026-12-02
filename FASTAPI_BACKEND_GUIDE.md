# VindiProperty - FastAPI Backend Implementation Guide

## Overview

This guide provides complete instructions for implementing the VindiProperty backend using FastAPI and Supabase. All endpoints are designed to work seamlessly with the frontend React components you've already built.

---

## Prerequisites

```bash
# Install Python 3.9+
python --version

# Install required packages
pip install fastapi uvicorn python-dotenv supabase postgrest-py pydantic
pip install openai python-multipart pillow

# For development
pip install pytest pytest-asyncio
```

---

## Project Structure

```
backend/
├── main.py                    # FastAPI app entry point
├── config.py                  # Configuration and environment
├── requirements.txt           # Python dependencies
├── routers/
│   ├── properties.py         # Property endpoints
│   ├── investment_deals.py    # Investment deal endpoints
│   ├── inquiries.py          # Inquiry endpoints
│   ├── favorites.py          # Favorites & watchlist endpoints
│   ├── dashboards.py         # Dashboard endpoints
│   ├── ai.py                 # AI integration endpoints
│   ├── subscriptions.py       # Subscription endpoints
│   └── payments.py           # Payment endpoints
├── models/
│   └── schemas.py            # Pydantic schemas
├── services/
│   ├── supabase_service.py   # Supabase interactions
│   ├── ai_service.py         # AI/OpenAI integration
│   ├── storage_service.py    # File upload handling
│   └── email_service.py      # Email notifications
└── middleware/
    └── auth.py               # Authentication middleware
```

---

## Step 1: Setup FastAPI Project

### 1.1 Create Project Structure

```bash
mkdir backend
cd backend
mkdir routers models services middleware
touch main.py config.py requirements.txt
```

### 1.2 Create requirements.txt

```txt
fastapi==0.104.1
uvicorn==0.24.0
python-dotenv==1.0.0
supabase==2.0.0
postgrest==0.10.0
pydantic==2.5.0
pydantic-settings==2.1.0
python-multipart==0.0.6
pillow==10.1.0
python-jose==3.3.0
passlib==1.7.4
PyJWT==2.8.1
openai==1.3.0
requests==2.31.0
aiofiles==23.2.1
pytest==7.4.0
pytest-asyncio==0.21.0
```

### 1.3 Install Dependencies

```bash
pip install -r requirements.txt
```

---

## Step 2: Configuration Setup

### 2.1 Create .env file

```env
# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# OpenAI
OPENAI_API_KEY=sk-...

# App
DEBUG=True
API_HOST=localhost
API_PORT=8000
CORS_ORIGINS=["http://localhost:5173", "http://localhost:3000", "https://yourdomain.com"]

# File Upload
MAX_UPLOAD_SIZE=52428800  # 50MB
UPLOAD_DIR=uploads

# Email
SMTP_SERVER=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
SENDER_EMAIL=noreply@vindistream.com

# JWT
SECRET_KEY=your-secret-key-change-this
ALGORITHM=HS256
```

### 2.2 Create config.py

```python
import os
from pydantic_settings import BaseSettings
from typing import List

class Settings(BaseSettings):
    # Supabase
    supabase_url: str = os.getenv("SUPABASE_URL", "")
    supabase_key: str = os.getenv("SUPABASE_KEY", "")
    supabase_service_role_key: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    
    # OpenAI
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
    
    # App
    debug: bool = os.getenv("DEBUG", "False") == "True"
    api_host: str = os.getenv("API_HOST", "localhost")
    api_port: int = int(os.getenv("API_PORT", "8000"))
    cors_origins: List[str] = ["*"]
    
    # File Upload
    max_upload_size: int = int(os.getenv("MAX_UPLOAD_SIZE", "52428800"))
    upload_dir: str = os.getenv("UPLOAD_DIR", "uploads")
    
    # JWT
    secret_key: str = os.getenv("SECRET_KEY", "your-secret-key-change-this")
    algorithm: str = "HS256"
    
    class Config:
        env_file = ".env"

settings = Settings()
```

---

## Step 3: Main FastAPI Application

### 3.1 Create main.py

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
import os

from config import settings
from routers import properties, investment_deals, inquiries, favorites, dashboards, ai, subscriptions, payments

# Create FastAPI app
app = FastAPI(
    title="VindiProperty API",
    description="Property Deal Sourcing and Investment Marketplace",
    version="1.0.0"
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Trusted Host Middleware
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=["localhost", "127.0.0.1"]
)

# Include routers
app.include_router(properties.router, prefix="/api/v1/properties", tags=["Properties"])
app.include_router(investment_deals.router, prefix="/api/v1/investment-deals", tags=["Investment Deals"])
app.include_router(inquiries.router, prefix="/api/v1/inquiries", tags=["Inquiries"])
app.include_router(favorites.router, prefix="/api/v1/favorites", tags=["Favorites"])
app.include_router(dashboards.router, prefix="/api/v1/dashboards", tags=["Dashboards"])
app.include_router(ai.router, prefix="/api/v1/ai", tags=["AI"])
app.include_router(subscriptions.router, prefix="/api/v1/subscriptions", tags=["Subscriptions"])
app.include_router(payments.router, prefix="/api/v1/payments", tags=["Payments"])

@app.get("/health")
async def health():
    """Health check endpoint"""
    return {"status": "healthy", "service": "VindiProperty API"}

@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "message": "Welcome to VindiProperty API",
        "docs": "/docs",
        "redoc": "/redoc"
    }

@app.exception_handler(Exception)
async def general_exception_handler(request, exc):
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.api_host,
        port=settings.api_port,
        reload=settings.debug
    )
```

---

## Step 4: Implement Routers

### 4.1 Create routers/properties.py

```python
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from typing import List, Optional
from pydantic import BaseModel
from datetime import datetime
import uuid

router = APIRouter()

class PropertyCreate(BaseModel):
    title: str
    description: str
    country: str
    city: str
    address: str
    property_type: str
    listing_type: str
    price: float
    bedrooms: Optional[int] = None
    bathrooms: Optional[int] = None
    land_size: Optional[float] = None
    building_size: Optional[float] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    amenities: Optional[List[str]] = None
    is_investment_opportunity: bool = False

class PropertyResponse(BaseModel):
    id: str
    title: str
    price: float
    city: str
    country: str
    property_type: str
    view_count: int
    status: str

@router.post("/", response_model=PropertyResponse)
async def create_property(property_data: PropertyCreate, user_id: str = Depends(get_current_user)):
    """Create a new property listing"""
    try:
        new_property = {
            "id": str(uuid.uuid4()),
            "owner_id": user_id,
            "title": property_data.title,
            "description": property_data.description,
            "country": property_data.country,
            "city": property_data.city,
            "address": property_data.address,
            "property_type": property_data.property_type,
            "listing_type": property_data.listing_type,
            "price": property_data.price,
            "bedrooms": property_data.bedrooms,
            "bathrooms": property_data.bathrooms,
            "land_size": property_data.land_size,
            "building_size": property_data.building_size,
            "latitude": property_data.latitude,
            "longitude": property_data.longitude,
            "amenities": property_data.amenities or [],
            "is_investment_opportunity": property_data.is_investment_opportunity,
            "status": "available",
            "view_count": 0,
            "created_at": datetime.utcnow().isoformat()
        }
        
        # Insert into Supabase
        from services.supabase_service import supabase_client
        result = supabase_client.table("properties").insert(new_property).execute()
        
        return PropertyResponse(**result.data[0])
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/", response_model=List[PropertyResponse])
async def get_properties(
    country: Optional[str] = None,
    city: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    property_type: Optional[str] = None,
    skip: int = 0,
    limit: int = 20
):
    """Get properties with filters"""
    try:
        from services.supabase_service import supabase_client
        
        query = supabase_client.table("properties").select("*").eq("verified", True)
        
        if country:
            query = query.eq("country", country)
        if city:
            query = query.eq("city", city)
        if property_type:
            query = query.eq("property_type", property_type)
        if min_price:
            query = query.gte("price", min_price)
        if max_price:
            query = query.lte("price", max_price)
        
        result = query.range(skip, skip + limit - 1).execute()
        
        return [PropertyResponse(**item) for item in result.data]
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/{property_id}", response_model=PropertyResponse)
async def get_property(property_id: str):
    """Get single property details"""
    try:
        from services.supabase_service import supabase_client
        
        result = supabase_client.table("properties").select("*").eq("id", property_id).execute()
        
        if not result.data:
            raise HTTPException(status_code=404, detail="Property not found")
        
        # Increment view count
        supabase_client.table("property_views").insert({
            "property_id": property_id,
            "viewed_at": datetime.utcnow().isoformat()
        }).execute()
        
        return PropertyResponse(**result.data[0])
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/{property_id}/upload-images")
async def upload_property_images(
    property_id: str,
    files: List[UploadFile] = File(...),
    user_id: str = Depends(get_current_user)
):
    """Upload images for a property"""
    try:
        from services.storage_service import upload_file
        
        image_urls = []
        for file in files:
            url = await upload_file(file, "property-images", f"{property_id}/")
            image_urls.append(url)
        
        # Save to database
        from services.supabase_service import supabase_client
        for idx, url in enumerate(image_urls):
            supabase_client.table("property_images").insert({
                "property_id": property_id,
                "image_url": url,
                "display_order": idx
            }).execute()
        
        return {"success": True, "images": image_urls}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.put("/{property_id}")
async def update_property(
    property_id: str,
    property_data: PropertyCreate,
    user_id: str = Depends(get_current_user)
):
    """Update property listing"""
    try:
        from services.supabase_service import supabase_client
        
        # Verify ownership
        result = supabase_client.table("properties").select("owner_id").eq("id", property_id).execute()
        if not result.data or result.data[0]["owner_id"] != user_id:
            raise HTTPException(status_code=403, detail="Unauthorized")
        
        update_data = property_data.dict(exclude_unset=True)
        update_data["updated_at"] = datetime.utcnow().isoformat()
        
        supabase_client.table("properties").update(update_data).eq("id", property_id).execute()
        
        return {"success": True, "message": "Property updated"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.delete("/{property_id}")
async def delete_property(property_id: str, user_id: str = Depends(get_current_user)):
    """Delete property"""
    try:
        from services.supabase_service import supabase_client
        
        # Verify ownership
        result = supabase_client.table("properties").select("owner_id").eq("id", property_id).execute()
        if not result.data or result.data[0]["owner_id"] != user_id:
            raise HTTPException(status_code=403, detail="Unauthorized")
        
        supabase_client.table("properties").delete().eq("id", property_id).execute()
        
        return {"success": True, "message": "Property deleted"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

def get_current_user():
    # This would typically extract user from JWT token
    # For now, return placeholder
    return "user-id"
```

### 4.2 Create routers/investment_deals.py

```python
from fastapi import APIRouter, Depends, HTTPException
from typing import List, Optional
from pydantic import BaseModel
from datetime import datetime
import uuid

router = APIRouter()

class InvestmentDealCreate(BaseModel):
    property_id: str
    purchase_price: float
    market_value: float
    repair_cost: Optional[float] = 0
    monthly_rent_estimate: Optional[float] = None
    expected_roi: float
    rental_yield: Optional[float] = None
    risk_level: str = "medium"
    investment_summary: Optional[str] = None

class InvestmentDealResponse(BaseModel):
    id: str
    property_id: str
    purchase_price: float
    expected_roi: float
    status: str

@router.post("/", response_model=InvestmentDealResponse)
async def create_investment_deal(
    deal_data: InvestmentDealCreate,
    user_id: str = Depends(get_current_user)
):
    """Create investment deal"""
    try:
        from services.supabase_service import supabase_client
        
        new_deal = {
            "id": str(uuid.uuid4()),
            "property_id": deal_data.property_id,
            "deal_sourcer_id": user_id,
            "purchase_price": deal_data.purchase_price,
            "market_value": deal_data.market_value,
            "repair_cost": deal_data.repair_cost,
            "monthly_rent_estimate": deal_data.monthly_rent_estimate,
            "expected_roi": deal_data.expected_roi,
            "rental_yield": deal_data.rental_yield,
            "risk_level": deal_data.risk_level,
            "investment_summary": deal_data.investment_summary,
            "status": "under_review",
            "created_at": datetime.utcnow().isoformat()
        }
        
        result = supabase_client.table("investment_deals").insert(new_deal).execute()
        
        return InvestmentDealResponse(**result.data[0])
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/", response_model=List[InvestmentDealResponse])
async def get_investment_deals(
    status: Optional[str] = None,
    min_roi: Optional[float] = None,
    max_roi: Optional[float] = None,
    skip: int = 0,
    limit: int = 20
):
    """Get investment deals with filters"""
    try:
        from services.supabase_service import supabase_client
        
        query = supabase_client.table("investment_deals").select("*").eq("status", "approved")
        
        if status:
            query = query.eq("status", status)
        if min_roi:
            query = query.gte("expected_roi", min_roi)
        if max_roi:
            query = query.lte("expected_roi", max_roi)
        
        result = query.range(skip, skip + limit - 1).execute()
        
        return [InvestmentDealResponse(**item) for item in result.data]
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/{deal_id}", response_model=InvestmentDealResponse)
async def get_investment_deal(deal_id: str):
    """Get single deal details"""
    try:
        from services.supabase_service import supabase_client
        
        result = supabase_client.table("investment_deals").select("*").eq("id", deal_id).execute()
        
        if not result.data:
            raise HTTPException(status_code=404, detail="Deal not found")
        
        return InvestmentDealResponse(**result.data[0])
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

def get_current_user():
    return "user-id"
```

### 4.3 Create routers/ai.py

```python
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
import openai
from config import settings

router = APIRouter()

class PropertyDescription(BaseModel):
    title: str
    bedrooms: int
    bathrooms: int
    property_type: str
    city: str
    country: str
    key_features: list

class InvestmentAnalysisRequest(BaseModel):
    property_title: str
    purchase_price: float
    market_value: float
    monthly_rent: float
    location: str

openai.api_key = settings.openai_api_key

@router.post("/generate-description")
async def generate_property_description(data: PropertyDescription):
    """Generate AI property description"""
    try:
        prompt = f"""Generate an engaging property description for:
- Title: {data.title}
- Type: {data.property_type}
- Location: {data.city}, {data.country}
- Bedrooms: {data.bedrooms}
- Bathrooms: {data.bathrooms}
- Features: {', '.join(data.key_features)}

Make it engaging, professional, and highlight key selling points."""

        response = openai.ChatCompletion.create(
            model="gpt-3.5-turbo",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=500
        )
        
        return {
            "description": response.choices[0].message.content
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/generate-analysis")
async def generate_investment_analysis(data: InvestmentAnalysisRequest):
    """Generate AI investment analysis"""
    try:
        roi = ((data.market_value - data.purchase_price) / data.purchase_price) * 100
        annual_rent = data.monthly_rent * 12
        rental_yield = (annual_rent / data.market_value) * 100
        
        prompt = f"""Analyze this investment opportunity:
- Property: {data.property_title}
- Location: {data.location}
- Purchase Price: ${data.purchase_price:,.0f}
- Market Value: ${data.market_value:,.0f}
- Expected ROI: {roi:.1f}%
- Rental Yield: {rental_yield:.1f}%
- Monthly Rent Estimate: ${data.monthly_rent:,.0f}

Provide a detailed investment analysis including:
1. Market assessment
2. Risk evaluation
3. Income potential
4. Recommendations"""

        response = openai.ChatCompletion.create(
            model="gpt-3.5-turbo",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=800
        )
        
        return {
            "analysis": response.choices[0].message.content,
            "roi": roi,
            "rental_yield": rental_yield
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/chat")
async def chat_with_assistant(message: str):
    """Chat with AI assistant"""
    try:
        response = openai.ChatCompletion.create(
            model="gpt-3.5-turbo",
            messages=[{"role": "user", "content": message}],
            max_tokens=500
        )
        
        return {
            "response": response.choices[0].message.content
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
```

### 4.4 Create other routers (template)

Create `routers/inquiries.py`, `routers/favorites.py`, `routers/dashboards.py`, `routers/subscriptions.py`, `routers/payments.py` following the same pattern as above.

---

## Step 5: Create Services

### 5.1 Create services/supabase_service.py

```python
from supabase import create_client
from config import settings

supabase_client = create_client(settings.supabase_url, settings.supabase_key)

class SupabaseService:
    @staticmethod
    def get_client():
        return supabase_client
    
    @staticmethod
    def query_table(table_name: str, query_filters: dict = None):
        query = supabase_client.table(table_name).select("*")
        if query_filters:
            for key, value in query_filters.items():
                query = query.eq(key, value)
        return query.execute()
    
    @staticmethod
    def insert_record(table_name: str, data: dict):
        return supabase_client.table(table_name).insert(data).execute()
    
    @staticmethod
    def update_record(table_name: str, data: dict, id_field: str, id_value: str):
        return supabase_client.table(table_name).update(data).eq(id_field, id_value).execute()
    
    @staticmethod
    def delete_record(table_name: str, id_field: str, id_value: str):
        return supabase_client.table(table_name).delete().eq(id_field, id_value).execute()
```

### 5.2 Create services/ai_service.py

```python
import openai
from config import settings

openai.api_key = settings.openai_api_key

class AIService:
    @staticmethod
    async def generate_text(prompt: str, max_tokens: int = 500):
        """Generate text using OpenAI"""
        response = openai.ChatCompletion.create(
            model="gpt-3.5-turbo",
            messages=[{"role": "user", "content": prompt}],
            max_tokens=max_tokens
        )
        return response.choices[0].message.content
    
    @staticmethod
    async def generate_property_description(property_data: dict) -> str:
        """Generate property description"""
        prompt = f"Generate engaging property description for: {property_data}"
        return await AIService.generate_text(prompt, max_tokens=500)
    
    @staticmethod
    async def generate_investment_analysis(deal_data: dict) -> str:
        """Generate investment analysis"""
        prompt = f"Analyze this investment deal: {deal_data}"
        return await AIService.generate_text(prompt, max_tokens=800)
```

---

## Step 6: Running the Backend

### 6.1 Development Mode

```bash
cd backend
python main.py
```

Or with uvicorn directly:

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 6.2 Access API

- **API Docs**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc
- **Health Check**: http://localhost:8000/health

---

## Step 7: Environment Configuration for Frontend

Update your frontend `.env` to point to the backend:

```env
VITE_API_URL=http://localhost:8000
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_KEY=your-anon-key
```

---

## Step 8: Testing

### 8.1 Unit Tests

```python
# test_api.py
import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"

def test_create_property():
    response = client.post("/api/v1/properties/", json={
        "title": "Test Property",
        "description": "Test",
        "country": "USA",
        "city": "NYC",
        "address": "123 Main St",
        "property_type": "house",
        "listing_type": "sale",
        "price": 500000
    })
    assert response.status_code == 200

# Run tests
# pytest test_api.py -v
```

---

## Step 9: Deployment

### 9.1 Deploy to Heroku

```bash
# Create Procfile
echo "web: uvicorn main:app --host 0.0.0.0 --port \$PORT" > Procfile

# Deploy
heroku login
heroku create your-app-name
heroku config:set SUPABASE_URL=...
git push heroku main
```

### 9.2 Deploy to Railway

```bash
# Create railway.json
# Use Railway CLI to deploy
railway up
```

---

## API Endpoint Summary

### Properties
- `POST /api/v1/properties` - Create property
- `GET /api/v1/properties` - List properties
- `GET /api/v1/properties/{id}` - Get property
- `PUT /api/v1/properties/{id}` - Update property
- `DELETE /api/v1/properties/{id}` - Delete property
- `POST /api/v1/properties/{id}/upload-images` - Upload images

### Investment Deals
- `POST /api/v1/investment-deals` - Create deal
- `GET /api/v1/investment-deals` - List deals
- `GET /api/v1/investment-deals/{id}` - Get deal

### AI
- `POST /api/v1/ai/generate-description` - Generate description
- `POST /api/v1/ai/generate-analysis` - Generate analysis
- `POST /api/v1/ai/chat` - Chat with AI

---

## Complete Router Template

For all other routers, follow this pattern:

```python
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import List, Optional

router = APIRouter()

class ItemCreate(BaseModel):
    # Define fields

class ItemResponse(BaseModel):
    # Define response fields

@router.post("/", response_model=ItemResponse)
async def create_item(item: ItemCreate):
    """Create item"""
    try:
        # Implementation
        pass
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/", response_model=List[ItemResponse])
async def get_items(skip: int = 0, limit: int = 20):
    """Get items"""
    try:
        # Implementation
        pass
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/{item_id}", response_model=ItemResponse)
async def get_item(item_id: str):
    """Get single item"""
    try:
        # Implementation
        pass
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.put("/{item_id}")
async def update_item(item_id: str, item: ItemCreate):
    """Update item"""
    try:
        # Implementation
        pass
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.delete("/{item_id}")
async def delete_item(item_id: str):
    """Delete item"""
    try:
        # Implementation
        pass
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
```

---

## Next Steps

1. ✅ Implement all routers following the templates above
2. ✅ Set up proper authentication with JWT
3. ✅ Add email notifications
4. ✅ Implement file upload/storage
5. ✅ Add caching for performance
6. ✅ Write comprehensive tests
7. ✅ Deploy to production
8. ✅ Monitor with Sentry/monitoring service

---

**Version**: 1.0.0  
**Last Updated**: 2026-06-15
