import React from 'react';
import { Move } from '../types';
import { MapPin, Home, Package, ArrowRight, Calendar, Trash2, Heart } from 'lucide-react';
import { motion } from 'motion/react';

interface MoveCardProps {
  move: Move;
  onClick: () => void;
  onDelete: (e: React.MouseEvent) => void;
}

export const MoveCard: React.FC<MoveCardProps> = ({ move, onClick, onDelete }) => {
  return (
    <motion.div 
      whileHover={{ y: -4, boxShadow: '0 12px 24px rgba(0,0,0,0.05)' }}
      whileTap={{ scale: 0.98 }}
      className="bg-white rounded-3xl border border-[#1a1a1a]/10 p-5 sm:p-6 cursor-pointer transition-all group"
      onClick={onClick}
    >
      <div className="flex justify-between items-start mb-4">
        <div className="bg-[#5A5A40]/10 p-3 rounded-2xl group-hover:bg-[#5A5A40] transition-colors">
          <Package className="w-6 h-6 text-[#5A5A40] group-hover:text-white" />
        </div>
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1 px-2 py-1 bg-pink-50 text-pink-600 rounded-lg text-[10px] font-bold uppercase tracking-wider">
            <Heart className="w-3 h-3 fill-current" />
            <span>Family Move</span>
          </div>
          <button 
            onClick={(e) => {
              e.stopPropagation();
              onDelete(e);
            }}
            className="p-2 text-red-500/40 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
            title="Delete Move"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${
            move.stage === 'Plan' ? 'bg-blue-50 text-blue-600' :
            move.stage === 'Scan' ? 'bg-orange-50 text-orange-600' :
            move.stage === 'Review' ? 'bg-purple-50 text-purple-600' :
            move.stage === 'Quote' ? 'bg-indigo-50 text-indigo-600' :
            move.stage === 'Billing' ? 'bg-pink-50 text-pink-600' :
            'bg-green-50 text-green-600'
          }`}>
            {move.stage}
          </span>
        </div>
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
          <div className="flex flex-col">
            <div className="flex items-center space-x-1 text-xs text-[#1a1a1a]/40">
              <Calendar className="w-3 h-3" />
              <span>{new Date(move.createdAt).toLocaleDateString()}</span>
            </div>
            {move.costEstimation && (
              <span className="text-sm font-bold text-[#5A5A40] mt-1">
                ${move.costEstimation.estimated_total_cost.toFixed(0)} est.
              </span>
            )}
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
