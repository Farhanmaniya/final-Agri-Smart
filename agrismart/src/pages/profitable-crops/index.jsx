import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '../../components/AppIcon';
import Button from '../../components/ui/Button';
import YieldPredictionModal from '../../components/YieldPredictionModal';
import YieldPredictionResults from '../../components/YieldPredictionResults';
import MainSidebar from '../../components/ui/MainSidebar';
import MobileNavigationBar from '../../components/ui/MobileNavigationBar';

const ProfitableCrops = () => {
  const { t } = useTranslation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [showYieldModal, setShowYieldModal] = useState(false);
  const [yieldResults, setYieldResults] = useState(null);
  const [formData, setFormData] = useState({
    nitrogen: '',
    phosphorus: '',
    potassium: '',
    temperature: '',
    ph: '',
    humidity: '',
    rainfall: ''
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleYieldPredict = (data) => {
    setYieldResults(data);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const API_BASE = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000';

    try {
      // Prepare payload matching backend API
      const payload = {
        nitrogen: Number(formData.nitrogen),
        phosphorus: Number(formData.phosphorus),
        potassium: Number(formData.potassium || 35),
        ph: Number(formData.ph),
        temperature: Number(formData.temperature),
        humidity: Number(formData.humidity),
        rainfall: Number(formData.rainfall)
      };

      const resp = await fetch(`${API_BASE}/api/crop-prediction/recommend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (resp.ok) {
        const data = await resp.json();
        // Normalize backend response to existing UI structure
        const normalized = {
          status: 'success',
          soil_analysis: {
            nitrogen: payload.nitrogen,
            phosphorus: payload.phosphorus,
            potassium: payload.potassium,
            ph: payload.ph
          },
          top_crops: [
            {
              crop_name: data.recommended_crop,
              roi: data.confidence,
              expected_yield: parseInt((data.yield_estimate?.estimated_yield_per_hectare || '0 kg').toString().replace(/\D/g, '')) / 1000 || 0,
              total_yield: parseInt((data.yield_estimate?.estimated_yield_per_hectare || '0 kg').toString().replace(/\D/g, '')) / 1000 || 0,
              market_price: Number((data.market_price?.current_price || '₹0/kg').toString().replace(/[^0-9.]/g, '')),
              total_revenue: Number((data.market_price?.expected_revenue_per_hectare || '₹0').toString().replace(/[^0-9.]/g, '')),
              total_cost: undefined,
              growing_season_days: undefined,
              water_requirement: undefined,
            },
            ...((data.alternatives || []).map((alt) => ({
              crop_name: alt.crop,
              roi: alt.suitability_score,
              expected_yield: undefined,
              total_yield: undefined,
              market_price: Number((alt.market_price || '₹0/kg').toString().replace(/[^0-9.]/g, '')),
              total_revenue: undefined,
              total_cost: undefined,
              growing_season_days: undefined,
              water_requirement: undefined,
            })))
          ],
          summary: {
            best_crop: data.recommended_crop,
            max_roi: data.confidence,
            total_investment_needed: undefined,
            expected_profit: Number((data.market_price?.expected_revenue_per_hectare || '0').toString().replace(/[^0-9.]/g, ''))
          },
          recommendations: [data.reasoning, ...(data.market_price ? [
            `Current price: ${data.market_price.current_price}`
          ] : [])]
        };
        setResults(normalized);
        setLoading(false);
        return;
      }

      // Fallback to mock on non-OK status
      const mockResults = generateMockResults(formData);
      setResults(mockResults);
      setLoading(false);
    } catch (error) {
      console.error('Error predicting crops:', error);
      // Fallback to mock on any error
      const mockResults = generateMockResults(formData);
      setResults(mockResults);
      setLoading(false);
    }
  };

  const generateMockResults = (data) => {
    const nitrogen = parseFloat(data.nitrogen);
    const phosphorus = parseFloat(data.phosphorus);
    const potassium = isNaN(parseFloat(data.potassium)) ? 35 : parseFloat(data.potassium);
    const ph = parseFloat(data.ph);
    const temperature = parseFloat(data.temperature);
    const humidity = parseFloat(data.humidity);
    const rainfall = parseFloat(data.rainfall);
    const farmSize = 1; // assume 1 hectare for mock calculations

    // Calculate crop suitability based on actual soil conditions
    const crops = [
      {
        crop_name: "Wheat",
        base_roi: 75,
        nutrient_requirements: { N: 120, P: 60, K: 40, pH_min: 6.0, pH_max: 7.5 },
        market_price: 250,
        base_yield: 4.5,
        growing_season_days: 120,
        water_requirement: "medium"
      },
      {
        crop_name: "Rice", 
        base_roi: 85,
        nutrient_requirements: { N: 100, P: 50, K: 50, pH_min: 5.5, pH_max: 7.0 },
        market_price: 350,
        base_yield: 5.0,
        growing_season_days: 150,
        water_requirement: "high"
      },
      {
        crop_name: "Cotton",
        base_roi: 70,
        nutrient_requirements: { N: 80, P: 40, K: 80, pH_min: 5.8, pH_max: 8.0 },
        market_price: 1200,
        base_yield: 2.5,
        growing_season_days: 180,
        water_requirement: "high"
      },
      {
        crop_name: "Corn",
        base_roi: 80,
        nutrient_requirements: { N: 150, P: 70, K: 60, pH_min: 6.0, pH_max: 7.0 },
        market_price: 175,
        base_yield: 6.0,
        growing_season_days: 100,
        water_requirement: "medium"
      },
      {
        crop_name: "Soybean",
        base_roi: 65,
        nutrient_requirements: { N: 60, P: 80, K: 100, pH_min: 6.0, pH_max: 7.0 },
        market_price: 400,
        base_yield: 3.0,
        growing_season_days: 120,
        water_requirement: "medium"
      }
    ];

    // Calculate actual ROI based on soil conditions
    const analyzedCrops = crops.map(crop => {
      // pH suitability factor
      const ph_suitable = ph >= crop.nutrient_requirements.pH_min && ph <= crop.nutrient_requirements.pH_max;
      const ph_factor = ph_suitable ? 1.0 : 0.7;

      // Nutrient efficiency calculation
      const n_efficiency = Math.min(1.2, nitrogen / crop.nutrient_requirements.N);
      const p_efficiency = Math.min(1.2, phosphorus / crop.nutrient_requirements.P);
      const k_efficiency = Math.min(1.2, potassium / crop.nutrient_requirements.K);
      
      const nutrient_factor = (n_efficiency * 0.5 + p_efficiency * 0.3 + k_efficiency * 0.2);
      
      // Calculate final metrics
      // Climate suitability adds simple modifiers for demo when backend not available
      const temp_factor = isNaN(temperature) ? 1 : (temperature >= 20 && temperature <= 32 ? 1 : 0.85);
      const humidity_factor = isNaN(humidity) ? 1 : (humidity >= 40 && humidity <= 85 ? 1 : 0.9);
      const rain_factor = isNaN(rainfall) ? 1 : (rainfall >= 60 && rainfall <= 300 ? 1 : 0.8);
      const suitability_factor = nutrient_factor * ph_factor * temp_factor * humidity_factor * rain_factor;
      const actual_roi = crop.base_roi * suitability_factor;
      const expected_yield = crop.base_yield * suitability_factor;
      const total_yield = expected_yield * farmSize;
      
      // Calculate costs and profits
      const revenue_per_ha = expected_yield * crop.market_price;
      const fertilizer_cost_per_ha = Math.max(0, 
        (Math.max(0, crop.nutrient_requirements.N - nitrogen) * 0.5) +
        (Math.max(0, crop.nutrient_requirements.P - phosphorus) * 0.7) +
        (Math.max(0, crop.nutrient_requirements.K - potassium) * 0.4)
      );
      
      const other_costs_per_ha = crop.base_yield * 50; // Base farming costs
      const total_cost_per_ha = fertilizer_cost_per_ha + other_costs_per_ha;
      const net_profit_per_ha = revenue_per_ha - total_cost_per_ha;
      
      const total_revenue = revenue_per_ha * farmSize;
      const total_cost = total_cost_per_ha * farmSize;
      const net_profit = net_profit_per_ha * farmSize;

      return {
        crop_name: crop.crop_name,
        roi: Math.round(actual_roi * 10) / 10,
        net_profit: Math.round(net_profit),
        expected_yield: Math.round(expected_yield * 10) / 10,
        total_yield: Math.round(total_yield * 10) / 10,
        market_price: crop.market_price,
        total_revenue: Math.round(total_revenue),
        total_cost: Math.round(total_cost),
        growing_season_days: crop.growing_season_days,
        water_requirement: crop.water_requirement,
        ph_suitable: ph_suitable,
        suitability_score: Math.round(suitability_factor * 100),
        fertilizer_plan: {
          urea_bags: Math.round(Math.max(0, crop.nutrient_requirements.N - nitrogen) * farmSize / 50 * 10) / 10,
          dap_bags: Math.round(Math.max(0, crop.nutrient_requirements.P - phosphorus) * farmSize / 50 * 10) / 10,
          mop_bags: Math.round(Math.max(0, crop.nutrient_requirements.K - potassium) * farmSize / 50 * 10) / 10,
          total_fertilizer_cost: Math.round(fertilizer_cost_per_ha * farmSize)
        }
      };
    });

    // Sort by ROI
    analyzedCrops.sort((a, b) => b.roi - a.roi);

    return {
      status: "success",
      soil_analysis: {
        nitrogen: nitrogen,
        phosphorus: phosphorus,
        potassium: potassium,
        ph: ph,
        farm_size: farmSize
      },
      top_crops: analyzedCrops,
      summary: {
        best_crop: analyzedCrops[0].crop_name,
        max_roi: analyzedCrops[0].roi,
        total_investment_needed: analyzedCrops[0].total_cost,
        expected_profit: analyzedCrops[0].net_profit
      },
      recommendations: [
        `Plant ${analyzedCrops[0].crop_name} for maximum profitability (ROI: ${analyzedCrops[0].roi}%)`,
        `Invest $${analyzedCrops[0].fertilizer_plan.total_fertilizer_cost} in fertilizers for optimal yield`,
        `Alternative: ${analyzedCrops[1].crop_name} (ROI: ${analyzedCrops[1].roi}%)`,
        analyzedCrops[0].ph_suitable ? "Soil pH is suitable for recommended crop" : "Consider soil pH adjustment for better crop performance",
        "Monitor market prices regularly for timing your sales"
      ]
    };
  };

  const defaultUserData = {
    username: "Farm Manager",
    email: "manager@farm.com",
    phone: "+91 00000 00000"
  };

  return (
    <div className="min-h-screen bg-background">
      <MainSidebar 
        isCollapsed={sidebarCollapsed} 
        onToggle={setSidebarCollapsed} 
        userData={defaultUserData}
      />
      <div className={`transition-agricultural ${sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-60'}`}>
        {/* Header */}
        <header className="bg-card border-b border-border p-4 lg:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-card-foreground">
                Profitable Crop Predictor 🌾
              </h1>
              <p className="text-muted-foreground mt-1">
                Get AI-powered crop recommendations based on soil nutrients and market profitability
              </p>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="p-4 lg:p-6 pb-20 lg:pb-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Input Form */}
            <div className="bg-card rounded-lg border border-border p-6">
              <div className="flex items-center space-x-3 mb-6">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Icon name="Sprout" size={24} color="var(--color-primary)" />
                </div>
                <h2 className="text-xl font-semibold text-card-foreground">Soil Analysis Input</h2>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-card-foreground mb-2">
                      Nitrogen (N) - kg/ha
                    </label>
                    <input
                      type="number"
                      name="nitrogen"
                      value={formData.nitrogen}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                      placeholder="e.g., 45"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-card-foreground mb-2">
                      Phosphorus (P) - kg/ha
                    </label>
                    <input
                      type="number"
                      name="phosphorus"
                      value={formData.phosphorus}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                      placeholder="e.g., 25"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-card-foreground mb-2">
                      Potassium (K) - kg/ha
                    </label>
                    <input
                      type="number"
                      name="potassium"
                      value={formData.potassium}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                      placeholder="e.g., 35"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-card-foreground mb-2">
                      Temperature (°C)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      name="temperature"
                      value={formData.temperature}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                      placeholder="e.g., 26"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-card-foreground mb-2">
                      Soil pH
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      name="ph"
                      value={formData.ph}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                      placeholder="e.g., 6.8"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-card-foreground mb-2">
                      Humidity (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      name="humidity"
                      value={formData.humidity}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                      placeholder="e.g., 60"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-card-foreground mb-2">
                      Rainfall (mm)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      name="rainfall"
                      value={formData.rainfall}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                      placeholder="e.g., 120"
                      required
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full"
                  iconName={loading ? "Loader2" : "TrendingUp"}
                  iconPosition="left"
                >
                  {loading ? "Analyzing..." : "Predict Profitable Crops"}
                </Button>
              </form>
            </div>

            {/* Results */}
            <div className="bg-card rounded-lg border border-border p-6">
              <div className="flex items-center space-x-3 mb-6">
                <div className="p-2 bg-success/10 rounded-lg">
                  <Icon name="BarChart3" size={24} color="var(--color-success)" />
                </div>
                <h2 className="text-xl font-semibold text-card-foreground">Profitability Analysis</h2>
              </div>

              {!results && !loading && (
                <div className="text-center py-12">
                  <Icon name="Sprout" size={48} color="var(--color-muted-foreground)" className="mx-auto mb-4" />
                  <p className="text-muted-foreground">Enter your soil data to get crop recommendations</p>
                </div>
              )}

              {loading && (
                <div className="text-center py-12">
                  <Icon name="Loader2" size={48} color="var(--color-primary)" className="mx-auto mb-4 animate-spin" />
                  <p className="text-muted-foreground">Analyzing soil data and market conditions...</p>
                </div>
              )}

              {results && (
                <div className="space-y-6">
                  {/* Summary */}
                  <div className="bg-success/10 rounded-lg p-4">
                    <h3 className="font-semibold text-success mb-2">Best Recommendation</h3>
                    <p className="text-sm text-card-foreground">
                      <strong>{results.summary.best_crop}</strong> with {results.summary.max_roi}% ROI
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Expected profit: ${results.summary.expected_profit.toLocaleString()}
                    </p>
                    <div className="mt-3">
                      <Button
                        type="button"
                        onClick={() => setShowYieldModal(true)}
                        iconName="TrendingUp"
                        iconPosition="left"
                      >
                        Predict My Yield
                      </Button>
                    </div>
                  </div>

                  {/* Top Crops */}
                  <div className="space-y-4">
                    <h3 className="font-semibold text-card-foreground">Top Profitable Crops</h3>
                    {results.top_crops.map((crop, index) => (
                      <div key={index} className="border border-border rounded-lg p-4">
                        <div className="flex items-center justify-between mb-3">
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <p><span className="font-medium">Expected Yield:</span> {crop.expected_yield} tons/ha</p>
                            <p><span className="font-medium">Total Yield:</span> {crop.total_yield} tons</p>
                            <p><span className="font-medium">Market Price:</span> ${crop.market_price}/ton</p>
                          </div>
                          <div>
                            <p><span className="font-medium">Total Revenue:</span> ${crop.total_revenue?.toLocaleString()}</p>
                            <p><span className="font-medium">Total Cost:</span> ${crop.total_cost?.toLocaleString()}</p>
                            <p><span className="font-medium">Growing Season:</span> {crop.growing_season_days} days</p>
                          </div>
                        </div>
                        
                        {crop.fertilizer_plan && (
                          <div className="mt-4 p-4 bg-blue-50 rounded-lg">
                            <h5 className="font-medium text-blue-900 mb-2">Fertilizer Plan</h5>
                            <div className="grid grid-cols-3 gap-2 text-sm text-blue-800">
                              <p>Urea: {crop.fertilizer_plan.urea_bags} bags</p>
                              <p>DAP: {crop.fertilizer_plan.dap_bags} bags</p>
                              <p>MOP: {crop.fertilizer_plan.mop_bags} bags</p>
                            </div>
                            <p className="text-sm text-blue-800 mt-2">
                              Total Fertilizer Cost: ${crop.fertilizer_plan.total_fertilizer_cost}
                            </p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  
                  {results.recommendations && (
                    <div className="bg-green-50 p-6 rounded-lg">
                      <h4 className="font-semibold text-green-900 mb-3">Recommendations</h4>
                      <ul className="space-y-2">
                        {results.recommendations.map((rec, index) => (
                          <li key={index} className="text-green-800 flex items-start">
                            <span className="text-green-600 mr-2">•</span>
                            {rec}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {yieldResults && (
                    <YieldPredictionResults yieldData={yieldResults} />
                  )}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
      <YieldPredictionModal
        isOpen={showYieldModal}
        onClose={() => setShowYieldModal(false)}
        recommendedCrop={results?.summary?.best_crop || ''}
        onPredict={handleYieldPredict}
      />
      <MobileNavigationBar />
    </div>
  );
};

export default ProfitableCrops;
