export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  createdAt: string;
}

export interface Move {
  id: string;
  userId: string;
  origin: string;
  destination: string;
  homeSize: 'Studio' | '1-Bedroom' | '2-Bedroom' | '3-Bedroom' | '4+ Bedroom';
  status: 'Planning' | 'Packing' | 'Moving' | 'Completed';
  stage: 'Plan' | 'Scan' | 'Review' | 'Quote' | 'Billing' | 'Completed';
  totalVolume: number;
  itemCount: number;
  totalChargeableWeight?: number;
  costEstimation?: CostEstimation;
  createdAt: string;
}

export interface CostEstimation {
  base_rate_per_kg: number;
  fuel_surcharge_percent: number;
  fixed_fees: {
    residential_pickup: number;
    liftgate_service: number;
  };
  estimated_total_cost: number;
}

export interface InventoryItem {
  id: string;
  moveId: string;
  room: string;
  name: string;
  category?: string;
  size: 'Small' | 'Medium' | 'Large';
  volume: number;
  imageUrl?: string;
  isFragile: boolean;
  aiMetadata?: {
    confidence: number;
    dimensions?: {
      length_cm: number;
      width_cm: number;
      height_cm: number;
      unit: string;
    };
    weight_logic?: {
      estimated_actual_weight_kg: number;
      volumetric_weight_kg: number;
      chargeable_weight_kg: number;
    };
  };
  createdAt: string;
}

export const ROOM_OPTIONS = [
  'Kitchen',
  'Bedroom',
  'Living Room',
  'Bathroom',
  'Office',
  'Dining Room',
  'Other'
];

export const SIZE_TIERS = {
  Small: { volume: 0.1, description: 'Microwave, bedside lamps, loose items' },
  Medium: { volume: 0.5, description: 'Chairs, small tables, large boxes' },
  Large: { volume: 2.0, description: 'Furniture, appliances (requires 2+ movers)' }
};
