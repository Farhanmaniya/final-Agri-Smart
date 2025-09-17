import React, { useState } from 'react';
import Button from './ui/Button';
import { X } from 'lucide-react';

const YieldPredictionModal = ({ isOpen, onClose, recommendedCrop, onPredict }) => {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    region: '',
    soil_type: '',
    crop: recommendedCrop || '',
    fertilizer_used: '',
    irrigation_used: '',
    weather_condition: '',
    days_to_harvest: ''
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      const API_BASE = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000';
      const response = await fetch(`${API_BASE}/api/yield-prediction/predict`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...formData,
          days_to_harvest: parseInt(formData.days_to_harvest)
        })
      });

      if (response.ok) {
        const result = await response.json();
        onPredict(result);
        onClose();
      } else {
        console.error('Yield prediction failed');
      }
    } catch (error) {
      console.error('Error predicting yield:', error);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold text-gray-900">Predict Crop Yield</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Region
              </label>
              <select
                name="region"
                value={formData.region}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              >
                <option value="">Select Region</option>
                <option value="North India">North India</option>
                <option value="South India">South India</option>
                <option value="West Bengal">West Bengal</option>
                <option value="Maharashtra">Maharashtra</option>
                <option value="Punjab">Punjab</option>
                <option value="Haryana">Haryana</option>
                <option value="Uttar Pradesh">Uttar Pradesh</option>
                <option value="Bihar">Bihar</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Soil Type
              </label>
              <select
                name="soil_type"
                value={formData.soil_type}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              >
                <option value="">Select Soil Type</option>
                <option value="Sandy">Sandy</option>
                <option value="Loamy">Loamy</option>
                <option value="Clay">Clay</option>
                <option value="Silt">Silt</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Crop
              </label>
              <input
                type="text"
                name="crop"
                value={formData.crop}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                placeholder="e.g., Rice, Wheat, Maize"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Fertilizer Used
              </label>
              <select
                name="fertilizer_used"
                value={formData.fertilizer_used}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              >
                <option value="">Select Fertilizer Type</option>
                <option value="Organic">Organic</option>
                <option value="Chemical">Chemical</option>
                <option value="Mixed">Mixed</option>
                <option value="None">None</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Irrigation Method
              </label>
              <select
                name="irrigation_used"
                value={formData.irrigation_used}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              >
                <option value="">Select Irrigation Method</option>
                <option value="Drip">Drip</option>
                <option value="Flood">Flood</option>
                <option value="Sprinkler">Sprinkler</option>
                <option value="Rainfed">Rainfed</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Weather Condition
              </label>
              <select
                name="weather_condition"
                value={formData.weather_condition}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              >
                <option value="">Select Weather Condition</option>
                <option value="Favorable">Favorable</option>
                <option value="Moderate">Moderate</option>
                <option value="Adverse">Adverse</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Days to Harvest
              </label>
              <input
                type="number"
                name="days_to_harvest"
                value={formData.days_to_harvest}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                placeholder="e.g., 120"
                min="30"
                max="400"
                required
              />
            </div>
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              iconName={loading ? "Loader2" : "TrendingUp"}
              iconPosition="left"
            >
              {loading ? 'Predicting...' : 'Predict Yield'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default YieldPredictionModal;
