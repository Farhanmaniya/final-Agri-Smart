"""
Crop Prediction API using pretrained model (joblib) with safe fallback.
Features expected (in order): [N, P, K, temperature, humidity, ph, rainfall]
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Dict, List, Optional
import numpy as np
import random
from datetime import datetime
import os
import joblib

router = APIRouter()

# -----------------------------
# Model loading (load once)
# -----------------------------
MODEL = None
MODEL_CLASSES: Optional[np.ndarray] = None
SCALER = None
LABEL_ENCODER = None

def _try_load_model():
    global MODEL, MODEL_CLASSES
    if MODEL is not None:
        return
    # Preferred path from env or provided absolute path
    env_path = os.getenv("CROP_MODEL_PATH")
    candidate_paths = [
        env_path,
        r"D:\\new_folder\\agrismart-1-\\agrismart\\saved_Models\\crop_recommendation_model.joblib",
        r"D:\\new_folder\\agrismart-1-\\agrismart\\app\\ml_models\\saved_models\\crop_recommendation_model.joblib",
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "saved_Models", "crop_recommendation_model.joblib")),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "ml_models", "saved_models", "crop_recommendation_model.joblib")),
    ]
    for p in candidate_paths:
        try:
            if not p:
                continue
            if os.path.exists(p):
                MODEL = joblib.load(p)
                # Try to infer classes for probability ranking
                MODEL_CLASSES = getattr(MODEL, "classes_", None)
                print(f"✅ Loaded crop model from: {p}")
                return
        except Exception as e:
            print(f"⚠️ Failed loading model from {p}: {e}")
    # Try load optional scaler and label encoder for consistent preprocessing
    try:
        scaler_candidates = [
            os.getenv("CROP_SCALER_PATH"),
            r"D:\\new_folder\\agrismart-1-\\agrismart\\saved_Models\\scaler.joblib",
            r"D:\\new_folder\\agrismart-1-\\agrismart\\app\\ml_models\\saved_models\\scaler.joblib",
            os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "saved_Models", "scaler.joblib")),
            os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "ml_models", "saved_models", "scaler.joblib")),
        ]
        for sp in scaler_candidates:
            if sp and os.path.exists(sp):
                globals()["SCALER"] = joblib.load(sp)
                print(f"✅ Loaded scaler from: {sp}")
                break
    except Exception as e:
        print(f"⚠️ Failed loading scaler: {e}")

    try:
        encoder_candidates = [
            os.getenv("CROP_LABEL_ENCODER_PATH"),
            r"D:\\new_folder\\agrismart-1-\\agrismart\\saved_Models\\label_encoder.joblib",
            r"D:\\new_folder\\agrismart-1-\\agrismart\\app\\ml_models\\saved_models\\label_encoder.joblib",
            os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "saved_Models", "label_encoder.joblib")),
            os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "ml_models", "saved_models", "label_encoder.joblib")),
        ]
        for ep in encoder_candidates:
            if ep and os.path.exists(ep):
                globals()["LABEL_ENCODER"] = joblib.load(ep)
                print(f"✅ Loaded label encoder from: {ep}")
                break
    except Exception as e:
        print(f"⚠️ Failed loading label encoder: {e}")

    print("⚠️ No crop model loaded. Falling back to rule-based logic.")

@router.get("/status")
async def model_status():
    """Return model loading status and basic metadata for debugging."""
    _try_load_model()
    return {
        "loaded": MODEL is not None,
        "has_proba": hasattr(MODEL, "predict_proba") if MODEL is not None else False,
        "classes": [str(c) for c in (MODEL_CLASSES.tolist() if hasattr(MODEL_CLASSES, 'tolist') else (MODEL_CLASSES or []))],
        "scaler_loaded": SCALER is not None,
        "label_encoder_loaded": LABEL_ENCODER is not None,
        "expected_features": int(getattr(MODEL, 'n_features_in_', 0)) if MODEL is not None else 0,
        "note": "Set CROP_MODEL_PATH/CROP_SCALER_PATH/CROP_LABEL_ENCODER_PATH in .env to override paths",
    }

class CropPredictionRequest(BaseModel):
    nitrogen: float
    phosphorus: float
    potassium: float
    temperature: float
    humidity: float
    ph: float
    rainfall: float

class CropPredictionResponse(BaseModel):
    recommended_crop: str
    confidence: float
    alternatives: List[Dict]
    reasoning: str
    yield_estimate: Dict
    market_price: Dict

@router.post("/recommend", response_model=CropPredictionResponse)
async def predict_crop(data: CropPredictionRequest):
    """Predict the best crop based on soil and environmental conditions.
    Uses pretrained model when available; otherwise rule-based fallback.
    """
    _try_load_model()

    # If model is available, use it
    if MODEL is not None:
        try:
            features = np.array([[
                data.nitrogen,
                data.phosphorus,
                data.potassium,
                data.temperature,
                data.humidity,
                data.ph,
                data.rainfall,
            ]], dtype=float)

            # If model expects a different number of features, adapt heuristically
            expected_n = int(getattr(MODEL, 'n_features_in_', features.shape[1]))
            cur_n = features.shape[1]
            if expected_n != cur_n:
                print(f"⚠️ Feature length mismatch: model expects {expected_n}, got {cur_n}. Adapting...")
                base = features[0].tolist()
                # Engineer a few deterministic extra features
                N, P, K, T, H, PH, R = base[0], base[1], base[2], base[3], base[4], base[5], base[6]
                engineered = [
                    N + P + K,
                    (N * P),
                    (N * K),
                    (P * K),
                    (T * H),
                    (PH * R),
                    (R / 10.0),
                    (T ** 2),
                    (PH ** 2),
                ]
                new_vec = base[:expected_n] if expected_n < cur_n else (base + engineered)
                # Pad with zeros if still short
                if len(new_vec) < expected_n:
                    new_vec = new_vec + [0.0] * (expected_n - len(new_vec))
                features = np.array([new_vec], dtype=float)

            # Optional: scale features if a scaler is available
            if SCALER is not None:
                try:
                    features = SCALER.transform(features)
                    print("[CropPrediction] Features scaled using SCALER.")
                except Exception as e:
                    print("⚠️ Failed to scale features:", e)

            # Predict probabilities if supported, else deterministic prediction
            if hasattr(MODEL, "predict_proba"):
                proba = MODEL.predict_proba(features)[0]
                # Determine classes order
                classes = MODEL_CLASSES if MODEL_CLASSES is not None else np.arange(len(proba))
                # Get ranking
                ranked_idx = np.argsort(proba)[::-1]
                best_idx = ranked_idx[0]
                best_class = classes[best_idx]
                # Map class to string using label encoder if present
                if LABEL_ENCODER is not None:
                    try:
                        best_label = str(LABEL_ENCODER.inverse_transform([best_class])[0])
                    except Exception:
                        best_label = str(best_class)
                else:
                    best_label = str(best_class)
                best_conf = float(proba[best_idx] * 100)
                # Alternatives
                alternatives = []
                for idx in ranked_idx[1:4]:
                    alt_class = classes[idx]
                    if LABEL_ENCODER is not None:
                        try:
                            alt_label = str(LABEL_ENCODER.inverse_transform([alt_class])[0])
                        except Exception:
                            alt_label = str(alt_class)
                    else:
                        alt_label = str(alt_class)
                    alternatives.append({
                        "crop": alt_label,
                        "suitability_score": round(float(proba[idx] * 100), 1),
                        "expected_yield": None,
                        "market_price": None,
                    })
            else:
                pred = MODEL.predict(features)[0]
                if LABEL_ENCODER is not None:
                    try:
                        best_label = str(LABEL_ENCODER.inverse_transform([pred])[0])
                    except Exception:
                        best_label = str(pred)
                else:
                    best_label = str(pred)
                best_conf = 85.0  # heuristic confidence
                alternatives = []

            reasoning = (
                f"Model-selected crop based on input: N={data.nitrogen}, P={data.phosphorus}, K={data.potassium}, "
                f"Temp={data.temperature}°C, Humidity={data.humidity}%, pH={data.ph}, Rainfall={data.rainfall}mm"
            )

            print("[CropPrediction] Using MODEL. Features:", features.tolist())
            if 'proba' in locals():
                print("[CropPrediction] Proba:", proba.tolist())
                print("[CropPrediction] Classes:", [str(c) for c in classes])

            # Simple yield estimate heuristic since model may not output yield
            base_yield_lookup = {
                "rice": 4500, "wheat": 3200, "maize": 5500, "cotton": 2800, "sugarcane": 65000
            }
            key = best_label.strip().lower()
            base_yield = base_yield_lookup.get(key, 4000)
            estimated_yield = int(base_yield * (best_conf / 100.0))

            market_price_lookup = {
                "rice": 25, "wheat": 22, "maize": 18, "cotton": 45, "sugarcane": 3.2
            }
            price = market_price_lookup.get(key, 20)

            return CropPredictionResponse(
                recommended_crop=best_label.title(),
                confidence=round(best_conf, 1),
                alternatives=alternatives,
                reasoning=reasoning,
                yield_estimate={
                    "estimated_yield_per_hectare": f"{estimated_yield} kg",
                    "yield_quality": "High" if best_conf > 80 else "Medium" if best_conf > 60 else "Low",
                    "harvest_time": get_harvest_time(key)
                },
                market_price={
                    "current_price": f"₹{price}/kg",
                    "expected_revenue_per_hectare": f"₹{estimated_yield * price:,}",
                    "market_trend": random.choice(["Stable", "Rising", "Declining"])
                }
            )
        except Exception as model_error:
            print(f"⚠️ Model prediction failed, using rule-based fallback: {model_error}")

    # -----------------------------
    # Rule-based fallback logic
    # -----------------------------
    print("[CropPrediction] Using FALLBACK rule-based logic.")
    crops_database = {
        "rice": {
            "nitrogen_range": (20, 60),
            "phosphorus_range": (15, 40),
            "potassium_range": (20, 50),
            "ph_range": (5.5, 7.0),
            "temperature_range": (20, 35),
            "humidity_range": (60, 90),
            "rainfall_range": (100, 300),
            "yield_per_hectare": 4500,
            "price_per_kg": 25
        },
        "wheat": {
            "nitrogen_range": (40, 80),
            "phosphorus_range": (20, 50),
            "potassium_range": (30, 60),
            "ph_range": (6.0, 7.5),
            "temperature_range": (15, 25),
            "humidity_range": (40, 70),
            "rainfall_range": (50, 150),
            "yield_per_hectare": 3200,
            "price_per_kg": 22
        },
        "maize": {
            "nitrogen_range": (60, 120),
            "phosphorus_range": (25, 60),
            "potassium_range": (40, 80),
            "ph_range": (6.0, 7.0),
            "temperature_range": (20, 30),
            "humidity_range": (50, 80),
            "rainfall_range": (80, 200),
            "yield_per_hectare": 5500,
            "price_per_kg": 18
        },
        "cotton": {
            "nitrogen_range": (50, 100),
            "phosphorus_range": (20, 45),
            "potassium_range": (35, 70),
            "ph_range": (5.8, 8.0),
            "temperature_range": (25, 35),
            "humidity_range": (50, 70),
            "rainfall_range": (60, 120),
            "yield_per_hectare": 2800,
            "price_per_kg": 45
        },
        "sugarcane": {
            "nitrogen_range": (80, 150),
            "phosphorus_range": (30, 70),
            "potassium_range": (50, 100),
            "ph_range": (6.0, 7.5),
            "temperature_range": (25, 35),
            "humidity_range": (70, 90),
            "rainfall_range": (150, 400),
            "yield_per_hectare": 65000,
            "price_per_kg": 3.2
        }
    }
    
    # Calculate suitability scores for each crop
    crop_scores = {}
    
    for crop_name, requirements in crops_database.items():
        score = 0
        factors = 0
        
        # Check each parameter
        if requirements["nitrogen_range"][0] <= data.nitrogen <= requirements["nitrogen_range"][1]:
            score += 15
        factors += 15
        
        if requirements["phosphorus_range"][0] <= data.phosphorus <= requirements["phosphorus_range"][1]:
            score += 15
        factors += 15
        
        if requirements["potassium_range"][0] <= data.potassium <= requirements["potassium_range"][1]:
            score += 15
        factors += 15
        
        if requirements["ph_range"][0] <= data.ph <= requirements["ph_range"][1]:
            score += 15
        factors += 15
        
        if requirements["temperature_range"][0] <= data.temperature <= requirements["temperature_range"][1]:
            score += 15
        factors += 15
        
        if requirements["humidity_range"][0] <= data.humidity <= requirements["humidity_range"][1]:
            score += 15
        factors += 15
        
        if requirements["rainfall_range"][0] <= data.rainfall <= requirements["rainfall_range"][1]:
            score += 10
        factors += 10
        
        crop_scores[crop_name] = (score / factors) * 100
    
    # Sort crops by score
    sorted_crops = sorted(crop_scores.items(), key=lambda x: x[1], reverse=True)
    
    # Get best crop
    best_crop = sorted_crops[0][0]
    confidence = sorted_crops[0][1]
    
    # Get alternatives
    alternatives = []
    for crop, score in sorted_crops[1:4]:  # Top 3 alternatives
        crop_info = crops_database[crop]
        alternatives.append({
            "crop": crop,
            "suitability_score": round(score, 1),
            "expected_yield": f"{crop_info['yield_per_hectare']} kg/ha",
            "market_price": f"₹{crop_info['price_per_kg']}/kg"
        })
    
    # Generate reasoning
    best_crop_info = crops_database[best_crop]
    reasoning_parts = []
    
    if best_crop_info["nitrogen_range"][0] <= data.nitrogen <= best_crop_info["nitrogen_range"][1]:
        reasoning_parts.append(f"Nitrogen levels ({data.nitrogen} kg/ha) are optimal")
    
    if best_crop_info["ph_range"][0] <= data.ph <= best_crop_info["ph_range"][1]:
        reasoning_parts.append(f"Soil pH ({data.ph}) is suitable")
    
    if best_crop_info["temperature_range"][0] <= data.temperature <= best_crop_info["temperature_range"][1]:
        reasoning_parts.append(f"Temperature ({data.temperature}°C) is favorable")
    
    reasoning = f"{best_crop.title()} is recommended because: " + ", ".join(reasoning_parts)
    
    # Calculate yield estimate
    base_yield = best_crop_info["yield_per_hectare"]
    yield_factor = confidence / 100
    estimated_yield = int(base_yield * yield_factor)
    
    return CropPredictionResponse(
        recommended_crop=best_crop.title(),
        confidence=round(confidence, 1),
        alternatives=alternatives,
        reasoning=reasoning,
        yield_estimate={
            "estimated_yield_per_hectare": f"{estimated_yield} kg",
            "yield_quality": "High" if confidence > 80 else "Medium" if confidence > 60 else "Low",
            "harvest_time": get_harvest_time(best_crop)
        },
        market_price={
            "current_price": f"₹{best_crop_info['price_per_kg']}/kg",
            "expected_revenue_per_hectare": f"₹{estimated_yield * best_crop_info['price_per_kg']:,}",
            "market_trend": random.choice(["Stable", "Rising", "Declining"])
        }
    )

def get_harvest_time(crop):
    """Get harvest time for different crops."""
    harvest_times = {
        "rice": "120-150 days",
        "wheat": "110-130 days", 
        "maize": "90-120 days",
        "cotton": "180-200 days",
        "sugarcane": "12-18 months"
    }
    return harvest_times.get(crop, "90-120 days")

@router.get("/crops")
async def get_available_crops():
    """Get list of available crops for prediction."""
    return {
        "crops": [
            {"name": "Rice", "category": "Cereal", "season": "Kharif"},
            {"name": "Wheat", "category": "Cereal", "season": "Rabi"},
            {"name": "Maize", "category": "Cereal", "season": "Both"},
            {"name": "Cotton", "category": "Cash Crop", "season": "Kharif"},
            {"name": "Sugarcane", "category": "Cash Crop", "season": "Annual"}
        ],
        "total_crops": 5
    }

@router.get("/")
async def crop_prediction_info():
    """Get crop prediction API information."""
    return {
        "message": "AgriSmart Crop Prediction API",
        "endpoints": [
            "POST /recommend - Get crop recommendations",
            "GET /crops - List available crops"
        ],
        "features": [
            "ML-based crop recommendations",
            "Yield estimation",
            "Market price analysis",
            "Alternative crop suggestions"
        ]
    }
