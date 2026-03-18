import React from 'react';
import { InventoryItem } from '../types';
import { Package, Trash2, AlertTriangle, Info } from 'lucide-react';
import { motion } from 'motion/react';

interface InventoryItemCardProps {
  item: InventoryItem;
  onDelete?: () => void;
}

export const InventoryItemCard: React.FC<InventoryItemCardProps> = ({ item, onDelete }) => {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
      whileTap={{ scale: 0.98 }}
      className="bg-white rounded-2xl border border-[#1a1a1a]/10 overflow-hidden shadow-sm hover:shadow-md transition-all"
    >
      <div className="relative aspect-square overflow-hidden bg-gray-100">
        {item.imageUrl ? (
          <img 
            src={item.imageUrl} 
            alt={item.name} 
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#1a1a1a]/20">
            <Package className="w-12 h-12" />
          </div>
        )}
        {item.isFragile && (
          <div className="absolute top-2 right-2 bg-red-500 text-white p-1.5 rounded-lg shadow-lg">
            <AlertTriangle className="w-4 h-4" />
          </div>
        )}
        <div className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-md text-white px-2 py-1 rounded-md text-[10px] uppercase tracking-widest font-bold">
          {item.room}
        </div>
      </div>

      <div className="p-4 space-y-2">
        <div className="flex justify-between items-start">
          <h3 className="font-bold text-lg leading-tight text-[#1a1a1a]">{item.name}</h3>
          {onDelete && (
            <button 
              onClick={(e) => { e.stopPropagation(); onDelete(); }}
              className="p-1 text-[#1a1a1a]/20 hover:text-red-500 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center space-x-2">
          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
            item.size === 'Large' ? 'bg-red-50 text-red-600' :
            item.size === 'Medium' ? 'bg-orange-50 text-orange-600' :
            'bg-green-50 text-green-600'
          }`}>
            {item.size}
          </span>
          <span className="text-[10px] text-[#1a1a1a]/40 uppercase tracking-widest font-medium">
            {item.volume.toFixed(2)} m³
          </span>
        </div>

        {item.category && (
          <div className="flex items-center space-x-1 text-[10px] text-[#1a1a1a]/60 italic">
            <Info className="w-3 h-3" />
            <span>{item.category}</span>
          </div>
        )}
      </div>
    </motion.div>
  );
};
