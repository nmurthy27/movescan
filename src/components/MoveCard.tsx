import React from 'react';
import { Move } from '../types';
import { MapPin, Home, Package, ArrowRight, Calendar } from 'lucide-react';
import { motion } from 'motion/react';

interface MoveCardProps {
  move: Move;
  onClick: () => void;
}

export const MoveCard: React.FC<MoveCardProps> = ({ move, onClick }) => {
  return (
    <motion.div 
      whileHover={{ y: -4, boxShadow: '0 12px 24px rgba(0,0,0,0.05)' }}
      className="bg-white rounded-3xl border border-[#1a1a1a]/10 p-6 cursor-pointer transition-all group"
      onClick={onClick}
    >
      <div className="flex justify-between items-start mb-4">
        <div className="bg-[#5A5A40]/10 p-3 rounded-2xl group-hover:bg-[#5A5A40] transition-colors">
          <Package className="w-6 h-6 text-[#5A5A40] group-hover:text-white" />
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
          move.status === 'Planning' ? 'bg-blue-50 text-blue-600' :
          move.status === 'Packing' ? 'bg-orange-50 text-orange-600' :
          move.status === 'Moving' ? 'bg-green-50 text-green-600' :
          'bg-gray-50 text-gray-600'
        }`}>
          {move.status}
        </span>
      </div>

      <div className="space-y-4">
        <div className="flex items-center space-x-3">
          <MapPin className="w-4 h-4 text-[#1a1a1a]/40" />
          <div className="flex items-center space-x-2">
            <span className="font-medium">{move.origin}</span>
            <ArrowRight className="w-3 h-3 text-[#1a1a1a]/40" />
            <span className="font-medium">{move.destination}</span>
          </div>
        </div>

        <div className="flex items-center space-x-3 text-sm text-[#1a1a1a]/60">
          <Home className="w-4 h-4" />
          <span>{move.homeSize}</span>
        </div>

        <div className="pt-4 border-t border-[#1a1a1a]/5 flex justify-between items-center">
          <div className="flex items-center space-x-1 text-xs text-[#1a1a1a]/40">
            <Calendar className="w-3 h-3" />
            <span>{new Date(move.createdAt).toLocaleDateString()}</span>
          </div>
          <div className="text-right">
            <span className="text-lg font-bold text-[#5A5A40]">{move.itemCount}</span>
            <span className="text-xs text-[#1a1a1a]/40 ml-1 uppercase tracking-widest">Items</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
