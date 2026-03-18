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
  totalVolume: number;
  itemCount: number;
  createdAt: string;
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
  aiMetadata?: any;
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
