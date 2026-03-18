import React, { useState, useEffect } from 'react';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { useAuthState } from 'react-firebase-hooks/auth';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { collection, query, where, orderBy, onSnapshot, addDoc, deleteDoc, doc, updateDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import { Layout } from './components/Layout';
import { MoveCard } from './components/MoveCard';
import { InventoryItemCard } from './components/InventoryItemCard';
import { CameraCapture } from './components/CameraCapture';
import { Move, InventoryItem, ROOM_OPTIONS, SIZE_TIERS } from './types';
import { analyzeItemImage } from './services/geminiService';
import { generateQuotePDF } from './services/pdfService';
import { Plus, ArrowLeft, ArrowRight, Camera, Upload, Trash2, FileText, ChevronRight, MapPin, Home, Package, AlertCircle, Loader2, ClipboardList, Send, CreditCard, CheckCircle2, UserPlus, FileCheck, Globe, Users, Plane, Ship, Truck, Heart } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  const [user, loadingAuth] = useAuthState(auth);
  const [moves, setMoves] = useState<Move[]>([]);
  const [selectedMove, setSelectedMove] = useState<Move | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [view, setView] = useState<'dashboard' | 'move-details' | 'add-move' | 'review' | 'quote' | 'billing'>('dashboard');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isRequestingQuote, setIsRequestingQuote] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ 
    title: string; 
    message: string; 
    onConfirm: () => void;
  } | null>(null);
  const [newMoveData, setNewMoveData] = useState({ origin: '', destination: '', homeSize: '2-Bedroom' as Move['homeSize'] });
  const [selectedRoom, setSelectedRoom] = useState(ROOM_OPTIONS[0]);

  // Fetch moves
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'moves'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setMoves(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Move)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'moves');
    });
    return () => unsubscribe();
  }, [user]);

  // Fetch items for selected move
  useEffect(() => {
    if (!selectedMove) return;
    const q = query(
      collection(db, `moves/${selectedMove.id}/items`),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setItems(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InventoryItem)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `moves/${selectedMove.id}/items`);
    });
    return () => unsubscribe();
  }, [selectedMove]);

  const handleCreateMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      const docRef = await addDoc(collection(db, 'moves'), {
        ...newMoveData,
        userId: user.uid,
        status: 'Planning',
        stage: 'Scan',
        totalVolume: 0,
        itemCount: 0,
        createdAt: new Date().toISOString()
      });
      setView('dashboard');
      setNewMoveData({ origin: '', destination: '', homeSize: '2-Bedroom' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'moves');
    }
  };

  const calculateCost = (chargeableWeight: number) => {
    const base_rate_per_kg = 1.50;
    const fuel_surcharge_percent = 0.12;
    const fixed_fees = {
      residential_pickup: 50.00,
      liftgate_service: 25.00
    };
    const subtotal = chargeableWeight * base_rate_per_kg;
    const estimated_total_cost = (subtotal * (1 + fuel_surcharge_percent)) + fixed_fees.residential_pickup + fixed_fees.liftgate_service;

    return {
      base_rate_per_kg,
      fuel_surcharge_percent,
      fixed_fees,
      estimated_total_cost
    };
  };

  const handleCapture = async (base64Image: string) => {
    if (!selectedMove) return;
    setIsAnalyzing(true);
    try {
      const analysis = await analyzeItemImage(base64Image);
      
      const itemData = {
        moveId: selectedMove.id,
        room: selectedRoom,
        name: analysis.name,
        category: analysis.category,
        size: analysis.size,
        volume: analysis.volume,
        imageUrl: base64Image,
        isFragile: analysis.isFragile,
        aiMetadata: { 
          confidence: analysis.confidence,
          dimensions: analysis.dimensions,
          weight_logic: analysis.weight_logic
        },
        createdAt: new Date().toISOString()
      };

      await addDoc(collection(db, `moves/${selectedMove.id}/items`), itemData);
      
      // Recalculate move totals and costs
      const newItems = [...items, { id: 'temp', ...itemData } as InventoryItem];
      const totalVolume = newItems.reduce((sum, item) => sum + item.volume, 0);
      const totalChargeableWeight = newItems.reduce((sum, item) => sum + (item.aiMetadata?.weight_logic?.chargeable_weight_kg || 0), 0);
      
      const costEstimation = calculateCost(totalChargeableWeight);

      await updateDoc(doc(db, 'moves', selectedMove.id), {
        itemCount: newItems.length,
        totalVolume,
        totalChargeableWeight,
        costEstimation
      });
      
      setSelectedMove(prev => prev ? {
        ...prev,
        itemCount: newItems.length,
        totalVolume,
        totalChargeableWeight,
        costEstimation
      } : null);

    } catch (error) {
      console.error("Analysis failed:", error);
      alert("AI Analysis failed. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDeleteItem = async (item: InventoryItem) => {
    if (!selectedMove) return;
    
    setDeleteConfirm({
      title: "Delete Item",
      message: `Are you sure you want to delete ${item.name}? This action cannot be undone.`,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, `moves/${selectedMove.id}/items`, item.id));
          
          const newItems = items.filter(i => i.id !== item.id);
          const totalVolume = newItems.reduce((sum, i) => sum + i.volume, 0);
          const totalChargeableWeight = newItems.reduce((sum, i) => sum + (i.aiMetadata?.weight_logic?.chargeable_weight_kg || 0), 0);
          
          const costEstimation = calculateCost(totalChargeableWeight);

          await updateDoc(doc(db, 'moves', selectedMove.id), {
            itemCount: newItems.length,
            totalVolume,
            totalChargeableWeight,
            costEstimation
          });
          
          setSelectedMove(prev => prev ? {
            ...prev,
            itemCount: newItems.length,
            totalVolume,
            totalChargeableWeight,
            costEstimation
          } : null);
          setDeleteConfirm(null);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `moves/${selectedMove.id}/items/${item.id}`);
        }
      }
    });
  };

  const handleDeleteMove = async (moveId: string) => {
    setDeleteConfirm({
      title: "Delete Move",
      message: "Are you sure you want to delete this entire move? All inventory data will be permanently lost.",
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'moves', moveId));
          setSelectedMove(null);
          setView('dashboard');
          setDeleteConfirm(null);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `moves/${moveId}`);
        }
      }
    });
  };

  const handleRequestQuote = async () => {
    if (!selectedMove) return;
    setIsRequestingQuote(true);
    try {
      await updateDoc(doc(db, 'moves', selectedMove.id), { stage: 'Billing' });
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 2000));
      setView('billing');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `moves/${selectedMove.id}`);
    } finally {
      setIsRequestingQuote(false);
    }
  };

  const handleProcessPayment = async () => {
    if (!selectedMove) return;
    setIsProcessingPayment(true);
    try {
      await updateDoc(doc(db, 'moves', selectedMove.id), { stage: 'Completed', status: 'Packing' });
      // Simulate payment processing
      await new Promise(resolve => setTimeout(resolve, 3000));
      setPaymentSuccess(true);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `moves/${selectedMove.id}`);
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const Stepper = ({ currentStep }: { currentStep: number }) => {
    const steps = [
      { id: 1, label: 'Register', icon: UserPlus },
      { id: 2, label: 'Plan', icon: ClipboardList },
      { id: 3, label: 'Scan', icon: Camera },
      { id: 4, label: 'Review', icon: FileCheck },
      { id: 5, label: 'Quote', icon: Send },
      { id: 6, label: 'Billing', icon: CreditCard },
    ];

    return (
      <div className="flex items-center justify-between max-w-3xl mx-auto mb-12 px-4 overflow-x-auto no-scrollbar py-2">
        {steps.map((step, index) => (
          <React.Fragment key={step.id}>
            <div className="flex flex-col items-center space-y-2 min-w-[60px]">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                currentStep >= step.id ? 'bg-[#5A5A40] text-white shadow-lg' : 'bg-gray-100 text-gray-400'
              }`}>
                <step.icon className="w-5 h-5" />
              </div>
              <span className={`text-[10px] font-bold uppercase tracking-widest ${
                currentStep >= step.id ? 'text-[#5A5A40]' : 'text-gray-400'
              }`}>{step.label}</span>
            </div>
            {index < steps.length - 1 && (
              <div className={`flex-1 h-0.5 mx-2 min-w-[20px] ${
                currentStep > step.id ? 'bg-[#5A5A40]' : 'bg-gray-100'
              }`} />
            )}
          </React.Fragment>
        ))}
      </div>
    );
  };

  if (loadingAuth) return <Layout><div className="flex justify-center py-20"><Loader2 className="animate-spin w-12 h-12 text-[#5A5A40]" /></div></Layout>;

  if (!user) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-12 sm:py-20 text-center space-y-6 sm:space-y-8">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-2xl px-4"
          >
            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-[#1a1a1a] mb-4 sm:6 leading-tight">
              Moving inventory made <span className="text-[#5A5A40] italic">effortless.</span>
            </h1>
            <p className="text-lg sm:text-xl text-[#1a1a1a]/60 mb-8 sm:10 leading-relaxed">
              Point your camera, snap a photo, and let our AI build your moving inventory in seconds. 
              Get instant volume estimations and verified leads.
            </p>
            <button 
              onClick={() => signInWithPopup(auth, new GoogleAuthProvider())}
              className="bg-[#5A5A40] text-white px-10 py-5 rounded-full font-bold text-xl shadow-2xl hover:bg-[#4a4a35] transition-all active:scale-95 mb-16"
            >
              Register Now
            </button>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:6 mb-8 sm:12">
              {[
                { icon: UserPlus, title: "1. Register", desc: "Quick setup with basic details" },
                { icon: ClipboardList, title: "2. Plan", desc: "Create your move profile" },
                { icon: Camera, title: "3. Scan", desc: "Click pictures of your items" },
                { icon: FileCheck, title: "4. Review", desc: "Get a Cost Estimate" },
                { icon: Send, title: "5. Quote", desc: "Ask for formal quotes" },
                { icon: CreditCard, title: "6. Billing", desc: "Secure payment & booking" }
              ].map((feature, i) => (
                <div key={i} className="bg-white p-5 sm:6 rounded-3xl border border-[#1a1a1a]/5 shadow-sm">
                  <feature.icon className="w-6 h-6 sm:8 sm:h-8 text-[#5A5A40] mb-3 sm:4 mx-auto" />
                  <h3 className="font-bold mb-1 sm:2 text-sm sm:text-base">{feature.title}</h3>
                  <p className="text-xs sm:text-sm text-[#1a1a1a]/60">{feature.desc}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <AnimatePresence mode="wait">
        {view === 'dashboard' && (
          <motion.div 
            key="dashboard"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-8"
          >
            <div className="bg-[#5A5A40] rounded-[2.5rem] p-8 sm:p-12 relative overflow-hidden text-white shadow-2xl">
              <div className="relative z-10 max-w-2xl">
                <div className="flex items-center space-x-3 mb-6">
                  <div className="flex -space-x-2">
                    <div className="w-10 h-10 rounded-full border-2 border-[#5A5A40] bg-white/10 flex items-center justify-center backdrop-blur-sm">
                      <Home className="w-5 h-5" />
                    </div>
                    <div className="w-10 h-10 rounded-full border-2 border-[#5A5A40] bg-white/10 flex items-center justify-center backdrop-blur-sm">
                      <Users className="w-5 h-5" />
                    </div>
                    <div className="w-10 h-10 rounded-full border-2 border-[#5A5A40] bg-white/10 flex items-center justify-center backdrop-blur-sm">
                      <Globe className="w-5 h-5" />
                    </div>
                  </div>
                  <span className="text-xs font-bold uppercase tracking-[0.2em] opacity-60">Global Relocation Partner</span>
                </div>
                <h1 className="text-4xl sm:text-6xl font-bold tracking-tight mb-6 leading-[1.1]">
                  Moving your world, <br />
                  <span className="opacity-40 italic font-serif font-light">wherever home is.</span>
                </h1>
                <p className="text-lg opacity-70 max-w-lg mb-8 leading-relaxed">
                  From family heirlooms to entire households, we bridge the distance between countries with AI-powered precision and human care.
                </p>
                <div className="flex flex-wrap gap-6">
                  <div className="flex items-center space-x-3 bg-white/5 px-5 py-3 rounded-2xl backdrop-blur-md border border-white/10">
                    <Plane className="w-5 h-5 opacity-60" />
                    <span className="text-sm font-medium">Air Freight</span>
                  </div>
                  <div className="flex items-center space-x-3 bg-white/5 px-5 py-3 rounded-2xl backdrop-blur-md border border-white/10">
                    <Ship className="w-5 h-5 opacity-60" />
                    <span className="text-sm font-medium">Ocean Cargo</span>
                  </div>
                  <div className="flex items-center space-x-3 bg-white/5 px-5 py-3 rounded-2xl backdrop-blur-md border border-white/10">
                    <Truck className="w-5 h-5 opacity-60" />
                    <span className="text-sm font-medium">Road Logistics</span>
                  </div>
                </div>
              </div>

              {/* Decorative Background Elements */}
              <div className="absolute top-0 right-0 w-1/2 h-full opacity-10 pointer-events-none">
                <Globe className="w-[150%] h-[150%] absolute -top-1/4 -right-1/4 animate-pulse" />
              </div>
              <div className="absolute -bottom-12 -right-12 w-64 h-64 bg-white/5 rounded-full blur-3xl" />
              <div className="absolute top-12 right-24 w-32 h-32 bg-white/10 rounded-full blur-2xl animate-bounce" style={{ animationDuration: '4s' }} />
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
              <div>
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Your Moves</h1>
                <p className="text-[#1a1a1a]/40 italic text-sm sm:text-base">Manage your active moving projects</p>
              </div>
              <button 
                onClick={() => setView('add-move')}
                className="w-full sm:w-auto bg-[#5A5A40] text-white px-6 py-3.5 rounded-full flex items-center justify-center space-x-2 hover:bg-[#4a4a35] transition-all shadow-lg active:scale-95"
              >
                <Plus className="w-5 h-5" />
                <span className="font-medium">Start New Move</span>
              </button>
            </div>

            {moves.length === 0 ? (
              <div className="bg-white rounded-3xl border-2 border-dashed border-[#1a1a1a]/10 p-20 text-center">
                <div className="bg-[#5A5A40]/5 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Package className="w-10 h-10 text-[#5A5A40]/40" />
                </div>
                <h2 className="text-2xl font-bold mb-2">No moves yet</h2>
                <p className="text-[#1a1a1a]/40 mb-8">Create your first move to start building your inventory.</p>
                <button 
                  onClick={() => setView('add-move')}
                  className="text-[#5A5A40] font-bold underline underline-offset-8 decoration-2 hover:text-[#4a4a35]"
                >
                  Create a move profile
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {moves.map(move => (
                  <MoveCard 
                    key={move.id} 
                    move={move} 
                    onClick={() => { 
                      setSelectedMove(move); 
                      if (move.stage === 'Review') setView('review');
                      else if (move.stage === 'Quote') setView('quote');
                      else if (move.stage === 'Billing') setView('billing');
                      else setView('move-details');
                    }} 
                    onDelete={() => handleDeleteMove(move.id)}
                  />
                ))}
              </div>
            )}
          </motion.div>
        )}

        {view === 'add-move' && (
          <motion.div 
            key="add-move"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="max-w-xl mx-auto"
          >
            <button 
              onClick={() => setView('dashboard')}
              className="flex items-center space-x-2 text-[#1a1a1a]/40 hover:text-[#1a1a1a] mb-8 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="text-sm font-medium uppercase tracking-widest">Back to Dashboard</span>
            </button>

            <Stepper currentStep={2} />

            <div className="bg-white rounded-3xl border border-[#1a1a1a]/10 p-6 sm:p-8 shadow-xl">
              <h2 className="text-2xl sm:text-3xl font-bold mb-6">Move Profile</h2>
              <form onSubmit={handleCreateMove} className="space-y-5 sm:space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40">Origin City</label>
                  <div className="relative">
                    <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#1a1a1a]/20" />
                    <input 
                      required
                      type="text" 
                      placeholder="e.g. New York, NY"
                      className="w-full pl-12 pr-4 py-3.5 sm:py-4 bg-gray-50 border border-[#1a1a1a]/5 rounded-2xl focus:ring-2 focus:ring-[#5A5A40] outline-none transition-all text-sm sm:text-base"
                      value={newMoveData.origin}
                      onChange={e => setNewMoveData({ ...newMoveData, origin: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40">Destination City</label>
                  <div className="relative">
                    <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#1a1a1a]/20" />
                    <input 
                      required
                      type="text" 
                      placeholder="e.g. Austin, TX"
                      className="w-full pl-12 pr-4 py-3.5 sm:py-4 bg-gray-50 border border-[#1a1a1a]/5 rounded-2xl focus:ring-2 focus:ring-[#5A5A40] outline-none transition-all text-sm sm:text-base"
                      value={newMoveData.destination}
                      onChange={e => setNewMoveData({ ...newMoveData, destination: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40">Home Size</label>
                  <div className="relative">
                    <Home className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#1a1a1a]/20" />
                    <select 
                      className="w-full pl-12 pr-4 py-3.5 sm:py-4 bg-gray-50 border border-[#1a1a1a]/5 rounded-2xl focus:ring-2 focus:ring-[#5A5A40] outline-none appearance-none transition-all text-sm sm:text-base"
                      value={newMoveData.homeSize}
                      onChange={e => setNewMoveData({ ...newMoveData, homeSize: e.target.value as any })}
                    >
                      <option>Studio</option>
                      <option>1-Bedroom</option>
                      <option>2-Bedroom</option>
                      <option>3-Bedroom</option>
                      <option>4+ Bedroom</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2">
                  <label className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40 block mb-3">Default Room Folders</label>
                  <div className="flex flex-wrap gap-2">
                    {ROOM_OPTIONS.filter(r => r !== 'Other').map(room => (
                      <span key={room} className="px-3 py-1 bg-[#5A5A40]/5 text-[#5A5A40] text-[10px] sm:text-xs font-medium rounded-full border border-[#5A5A40]/10">
                        {room}
                      </span>
                    ))}
                  </div>
                  <p className="text-[10px] text-[#1a1a1a]/40 mt-2 italic">These folders will be created automatically for your inventory.</p>
                </div>

                <button 
                  type="submit"
                  className="w-full bg-[#5A5A40] text-white py-4 sm:py-5 rounded-2xl font-bold text-base sm:text-lg hover:bg-[#4a4a35] transition-all shadow-lg active:scale-[0.98]"
                >
                  Create Move Profile
                </button>
              </form>
            </div>
          </motion.div>
        )}

        {view === 'move-details' && selectedMove && (
          <motion.div 
            key="move-details"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-8"
          >
            <Stepper currentStep={3} />
            
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="space-y-3">
                <button 
                  onClick={() => setView('dashboard')}
                  className="flex items-center space-x-2 text-[#1a1a1a]/40 hover:text-[#1a1a1a] mb-1 transition-colors active:scale-95"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-widest">Dashboard</span>
                </button>
                <h1 className="text-2xl sm:text-4xl font-bold tracking-tight flex flex-wrap items-center gap-2 sm:gap-3">
                  {selectedMove.origin} <ArrowRight className="w-4 h-4 sm:w-6 sm:h-6 text-[#1a1a1a]/20" /> {selectedMove.destination}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm text-[#1a1a1a]/60">
                  <span className="flex items-center gap-1"><Home className="w-4 h-4" /> {selectedMove.homeSize}</span>
                  <span className="hidden sm:inline w-1 h-1 bg-[#1a1a1a]/20 rounded-full"></span>
                  <span className="flex items-center gap-1"><Package className="w-4 h-4" /> {selectedMove.itemCount} Items</span>
                  <span className="hidden sm:inline w-1 h-1 bg-[#1a1a1a]/20 rounded-full"></span>
                  <span className="font-bold text-[#5A5A40]">{selectedMove.totalVolume.toFixed(2)} m³ Total</span>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:flex items-center gap-2 sm:space-x-3">
                <button 
                  onClick={() => handleDeleteMove(selectedMove.id)}
                  className="flex items-center justify-center p-3.5 text-red-500 hover:bg-red-50 rounded-2xl transition-all active:scale-95 border border-red-100 shadow-sm"
                  title="Delete Move"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
                <button 
                  onClick={async () => { 
                    await updateDoc(doc(db, 'moves', selectedMove.id), { stage: 'Review' });
                    setView('review'); 
                  }}
                  className="flex items-center justify-center bg-white border border-[#1a1a1a]/10 px-4 sm:px-6 py-3.5 rounded-2xl font-bold space-x-2 hover:bg-gray-50 transition-all shadow-sm active:scale-95"
                >
                  <FileCheck className="w-5 h-5" />
                  <span className="hidden sm:inline">Finish & Review</span>
                </button>
                <button 
                  onClick={() => setIsCameraOpen(true)}
                  className="col-span-1 sm:col-auto bg-[#5A5A40] text-white px-6 sm:px-8 py-3.5 rounded-2xl font-bold flex items-center justify-center space-x-2 hover:bg-[#4a4a35] transition-all shadow-lg active:scale-95"
                >
                  <Camera className="w-5 h-5" />
                  <span className="hidden sm:inline">Scan Item</span>
                  <span className="sm:hidden">Scan</span>
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button 
                onClick={() => setView('review')}
                className="bg-[#1a1a1a] text-white px-8 py-4 rounded-2xl font-bold flex items-center space-x-3 hover:bg-black transition-all shadow-xl active:scale-95"
              >
                <span>Review Inventory</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile FAB */}
            <div className="sm:hidden fixed bottom-6 right-6 z-40">
              <button 
                onClick={() => setIsCameraOpen(true)}
                className="w-16 h-16 bg-[#5A5A40] text-white rounded-full flex items-center justify-center shadow-2xl active:scale-90 transition-transform"
              >
                <Camera className="w-8 h-8" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
              <div className="lg:col-span-1 space-y-6">
                <div className="bg-white rounded-3xl border border-[#1a1a1a]/10 p-6 shadow-sm">
                  <h3 className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40 mb-4">Freight & Logistics</h3>
                  <div className="space-y-4">
                    <div className="flex items-center space-x-3 p-3 bg-blue-50/50 rounded-2xl border border-blue-100/50">
                      <div className="bg-blue-500/10 p-2 rounded-xl">
                        <Plane className="w-4 h-4 text-blue-600" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-blue-900">Air Freight Ready</p>
                        <p className="text-[10px] text-blue-700/60">Optimized for rapid global transit</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-3 p-3 bg-emerald-50/50 rounded-2xl border border-emerald-100/50">
                      <div className="bg-emerald-500/10 p-2 rounded-xl">
                        <Ship className="w-4 h-4 text-emerald-600" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-emerald-900">Ocean Cargo Eligible</p>
                        <p className="text-[10px] text-emerald-700/60">Standard container volume matched</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-3xl border border-[#1a1a1a]/10 p-6 shadow-sm">
                  <h3 className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40 mb-4">Room Folders</h3>
                  <div className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible pb-2 lg:pb-0 gap-2 sm:gap-1 no-scrollbar">
                    {ROOM_OPTIONS.map(room => (
                      <button 
                        key={room}
                        onClick={() => setSelectedRoom(room)}
                        className={`whitespace-nowrap lg:whitespace-normal text-left px-4 py-2.5 sm:py-3 rounded-xl flex justify-between items-center transition-all active:scale-95 ${
                          selectedRoom === room ? 'bg-[#5A5A40] text-white shadow-md' : 'hover:bg-[#5A5A40]/5 text-[#1a1a1a]/60 bg-gray-50 lg:bg-transparent'
                        }`}
                      >
                        <span className="font-medium text-sm sm:text-base mr-3 lg:mr-0">{room}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          selectedRoom === room ? 'bg-white/20' : 'bg-[#1a1a1a]/5'
                        }`}>
                          {items.filter(i => i.room === room).length}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {selectedMove.costEstimation && (
                  <div className="bg-[#5A5A40] text-white rounded-3xl p-6 shadow-lg space-y-4">
                    <h3 className="text-[10px] font-bold uppercase tracking-widest opacity-60">Financial Summary</h3>
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="opacity-80">Chargeable Weight</span>
                        <span className="font-bold">{selectedMove.totalChargeableWeight?.toFixed(1)} kg</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="opacity-80">Base Rate</span>
                        <span className="font-bold">${selectedMove.costEstimation.base_rate_per_kg.toFixed(2)}/kg</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="opacity-80">Fuel Surcharge</span>
                        <span className="font-bold">{(selectedMove.costEstimation.fuel_surcharge_percent * 100).toFixed(0)}%</span>
                      </div>
                      <div className="pt-2 border-t border-white/10 flex justify-between items-end">
                        <span className="text-xs opacity-80">Estimated Total</span>
                        <span className="text-2xl font-bold">${selectedMove.costEstimation.estimated_total_cost.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-3">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-2xl font-bold">{selectedRoom} Inventory</h2>
                  <div className="text-sm text-[#1a1a1a]/40">
                    {items.filter(i => i.room === selectedRoom).length} Items in this room
                  </div>
                </div>

                {items.filter(i => i.room === selectedRoom).length === 0 ? (
                  <div className="bg-white rounded-3xl border-2 border-dashed border-[#1a1a1a]/10 p-20 text-center">
                    <div className="bg-[#5A5A40]/5 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Camera className="w-8 h-8 text-[#5A5A40]/40" />
                    </div>
                    <h3 className="text-xl font-bold mb-1">No items scanned yet</h3>
                    <p className="text-[#1a1a1a]/40 mb-6">Start scanning items in the {selectedRoom} to build your list.</p>
                    <button 
                      onClick={() => setIsCameraOpen(true)}
                      className="bg-[#5A5A40] text-white px-8 py-3 rounded-2xl font-bold shadow-md hover:scale-105 transition-all"
                    >
                      Open AI Scanner
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                    {items.filter(i => i.room === selectedRoom).map(item => (
                      <InventoryItemCard 
                        key={item.id} 
                        item={item} 
                        onDelete={() => handleDeleteItem(item)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {view === 'review' && selectedMove && (
          <motion.div 
            key="review"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="space-y-8"
          >
            <Stepper currentStep={4} />
            
            <div className="flex justify-between items-center">
              <button 
                onClick={() => setView('move-details')}
                className="flex items-center space-x-2 text-[#1a1a1a]/40 hover:text-[#1a1a1a] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-widest">Back to Scan</span>
              </button>
              <h1 className="text-3xl font-bold">Review Inventory</h1>
              <button 
                onClick={() => generateQuotePDF(selectedMove, items)}
                className="flex items-center space-x-2 text-[#5A5A40] font-bold underline underline-offset-4"
              >
                <FileText className="w-4 h-4" />
                <span>Download PDF</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-6">
                <div className="bg-white rounded-3xl border border-[#1a1a1a]/10 overflow-hidden">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 border-b border-[#1a1a1a]/10">
                      <tr>
                        <th className="px-6 py-4 font-bold uppercase tracking-widest text-[10px] text-[#1a1a1a]/40">Item</th>
                        <th className="px-6 py-4 font-bold uppercase tracking-widest text-[10px] text-[#1a1a1a]/40">Room</th>
                        <th className="px-6 py-4 font-bold uppercase tracking-widest text-[10px] text-[#1a1a1a]/40">Weight</th>
                        <th className="px-6 py-4 font-bold uppercase tracking-widest text-[10px] text-[#1a1a1a]/40 text-right">Volume</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a1a1a]/5">
                      {items.map(item => (
                        <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-6 py-4 font-medium">{item.name}</td>
                          <td className="px-6 py-4 text-[#1a1a1a]/60">{item.room}</td>
                          <td className="px-6 py-4 text-[#1a1a1a]/60">{item.aiMetadata?.weight_logic?.chargeable_weight_kg.toFixed(1)} kg</td>
                          <td className="px-6 py-4 text-right font-mono">{item.volume.toFixed(2)} m³</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-1 space-y-6">
                <div className="bg-white rounded-3xl border border-[#1a1a1a]/10 p-8 shadow-sm space-y-6">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40">Move Summary</h3>
                  <div className="space-y-4">
                    <div className="flex justify-between border-b border-[#1a1a1a]/5 pb-4">
                      <span className="text-[#1a1a1a]/60">Total Rooms</span>
                      <span className="font-bold">{new Set(items.map(i => i.room)).size}</span>
                    </div>
                    <div className="flex justify-between border-b border-[#1a1a1a]/5 pb-4">
                      <span className="text-[#1a1a1a]/60">Total Items</span>
                      <span className="font-bold">{items.length}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-[#5A5A40] text-white rounded-3xl p-8 shadow-xl space-y-6">
                  <h3 className="text-xs font-bold uppercase tracking-widest opacity-60">Financial Logic Summary</h3>
                  <div className="space-y-4">
                    <div className="flex justify-between border-b border-white/10 pb-4">
                      <span className="opacity-80">Total Chargeable Weight</span>
                      <span className="font-bold">{selectedMove.totalChargeableWeight?.toFixed(1)} kg</span>
                    </div>
                    <div className="flex justify-between border-b border-white/10 pb-4">
                      <span className="opacity-80">Volumetric Volume</span>
                      <span className="font-bold">{selectedMove.totalVolume.toFixed(2)} m³</span>
                    </div>
                    <div className="pt-2 space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="opacity-80">Estimated Total</span>
                        <span className="text-3xl font-bold">
                          ${(selectedMove.costEstimation?.estimated_total_cost || calculateCost(selectedMove.totalChargeableWeight || 0).estimated_total_cost).toFixed(2)}
                        </span>
                      </div>
                      <p className="text-[10px] opacity-60 italic">Verified by AI Visual Auditor</p>
                    </div>
                  </div>
                  <button 
                    onClick={async () => {
                      await updateDoc(doc(db, 'moves', selectedMove.id), { stage: 'Quote' });
                      setView('quote');
                    }}
                    className="w-full bg-white text-[#5A5A40] py-4 rounded-2xl font-bold text-lg shadow-lg hover:bg-gray-50 transition-all active:scale-95"
                  >
                    Ask for a Quote
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {view === 'quote' && selectedMove && (
          <motion.div 
            key="quote"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="max-w-3xl mx-auto space-y-8"
          >
            <Stepper currentStep={5} />
            
            <div className="bg-white rounded-[40px] border border-[#1a1a1a]/10 p-8 sm:p-12 shadow-2xl space-y-10">
              <div className="text-center space-y-4">
                <div className="bg-[#5A5A40]/10 w-20 h-20 rounded-full flex items-center justify-center mx-auto">
                  <Send className="w-10 h-10 text-[#5A5A40]" />
                </div>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1a1a1a]">Request Formal Quote</h2>
                <p className="text-[#1a1a1a]/60 max-w-md mx-auto">
                  We'll send your AI-verified inventory to our top-rated moving partners to get you the best possible price.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="bg-gray-50 p-6 rounded-3xl space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40">Inventory Summary</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-[#1a1a1a]/60">Total Items</span>
                      <span className="font-bold text-[#1a1a1a]">{selectedMove.itemCount}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-[#1a1a1a]/60">Total Volume</span>
                      <span className="font-bold text-[#1a1a1a]">{selectedMove.totalVolume.toFixed(2)} m³</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-[#1a1a1a]/60">Chargeable Weight</span>
                      <span className="font-bold text-[#1a1a1a]">{selectedMove.totalChargeableWeight?.toFixed(1)} kg</span>
                    </div>
                  </div>
                </div>
                <div className="bg-[#5A5A40]/5 p-6 rounded-3xl space-y-4 border border-[#5A5A40]/10">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-[#5A5A40]/60">Estimated Cost</h3>
                  <div className="space-y-1">
                    <span className="text-4xl font-bold text-[#5A5A40]">
                      ${(selectedMove.costEstimation?.estimated_total_cost || calculateCost(selectedMove.totalChargeableWeight || 0).estimated_total_cost).toFixed(2)}
                    </span>
                    <p className="text-[10px] text-[#5A5A40]/60 italic">Includes fuel surcharge and fixed fees.</p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <button 
                  onClick={handleRequestQuote}
                  disabled={isRequestingQuote}
                  className="w-full bg-[#5A5A40] text-white py-5 rounded-2xl font-bold text-lg flex items-center justify-center space-x-3 hover:bg-[#4a4a35] transition-all shadow-xl active:scale-[0.98] disabled:opacity-50"
                >
                  {isRequestingQuote ? (
                    <>
                      <Loader2 className="w-6 h-6 animate-spin" />
                      <span>Requesting...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-6 h-6" />
                      <span>Send Quote Request</span>
                    </>
                  )}
                </button>
                <button 
                  onClick={() => setView('move-details')}
                  className="w-full text-[#1a1a1a]/40 font-bold text-sm uppercase tracking-widest hover:text-[#1a1a1a] transition-colors"
                >
                  Back to Inventory
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {view === 'billing' && selectedMove && (
          <motion.div 
            key="billing"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="max-w-xl mx-auto space-y-8"
          >
            <Stepper currentStep={6} />
            
            <div className="bg-white rounded-[40px] border border-[#1a1a1a]/10 p-8 sm:p-10 shadow-2xl space-y-8">
              <div className="flex items-center space-x-4">
                <div className="bg-[#5A5A40] p-3 rounded-2xl">
                  <CreditCard className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-[#1a1a1a]">Billing & Payment</h2>
                  <p className="text-xs text-[#1a1a1a]/40 uppercase tracking-widest font-bold">Secure Checkout</p>
                </div>
              </div>

              {paymentSuccess ? (
                <div className="text-center py-10 space-y-6">
                  <div className="bg-green-50 w-20 h-20 rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-10 h-10 text-green-500" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-2xl font-bold text-green-600">Payment Successful!</h3>
                    <p className="text-[#1a1a1a]/60">Your move is now officially booked. Our team will contact you shortly.</p>
                  </div>
                  <button 
                    onClick={() => setView('dashboard')}
                    className="bg-[#5A5A40] text-white px-8 py-4 rounded-2xl font-bold hover:bg-[#4a4a35] transition-all"
                  >
                    Return to Dashboard
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="bg-gray-50 p-6 rounded-3xl space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium text-[#1a1a1a]">Move Reservation Fee</span>
                      <span className="text-xl font-bold text-[#1a1a1a]">${((selectedMove.costEstimation?.estimated_total_cost || 0) * 0.1).toFixed(2)}</span>
                    </div>
                    <p className="text-[10px] text-[#1a1a1a]/40 italic">A 10% deposit is required to lock in your moving date and rates.</p>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-[#1a1a1a]/40">Card Details</label>
                      <div className="bg-gray-50 border border-[#1a1a1a]/5 p-4 rounded-2xl flex items-center space-x-3">
                        <CreditCard className="w-5 h-5 text-[#1a1a1a]/20" />
                        <input type="text" placeholder="XXXX XXXX XXXX XXXX" className="bg-transparent outline-none w-full text-sm text-[#1a1a1a]" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-[#1a1a1a]/40">Expiry</label>
                        <input type="text" placeholder="MM/YY" className="bg-gray-50 border border-[#1a1a1a]/5 p-4 rounded-2xl outline-none w-full text-sm text-[#1a1a1a]" />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-[#1a1a1a]/40">CVC</label>
                        <input type="text" placeholder="***" className="bg-gray-50 border border-[#1a1a1a]/5 p-4 rounded-2xl outline-none w-full text-sm text-[#1a1a1a]" />
                      </div>
                    </div>
                  </div>

                  <button 
                    onClick={handleProcessPayment}
                    disabled={isProcessingPayment}
                    className="w-full bg-[#5A5A40] text-white py-5 rounded-2xl font-bold text-lg flex items-center justify-center space-x-3 hover:bg-[#4a4a35] transition-all shadow-xl active:scale-[0.98] disabled:opacity-50"
                  >
                    {isProcessingPayment ? (
                      <>
                        <Loader2 className="w-6 h-6 animate-spin" />
                        <span>Processing...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-6 h-6" />
                        <span>Pay Deposit</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals */}
      <AnimatePresence>
        {isCameraOpen && (
          <CameraCapture 
            onCapture={handleCapture} 
            onClose={() => setIsCameraOpen(false)} 
          />
        )}
        
        {isAnalyzing && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-3xl p-10 max-w-sm w-full text-center space-y-6 shadow-2xl">
              <div className="relative w-20 h-20 mx-auto">
                <Loader2 className="w-20 h-20 text-[#5A5A40] animate-spin" />
                <Package className="w-8 h-8 text-[#5A5A40] absolute inset-0 m-auto" />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-bold">AI Analysis in Progress</h3>
                <p className="text-[#1a1a1a]/60">Identifying item, estimating volume, and checking for fragility...</p>
              </div>
              <div className="pt-4">
                <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ x: '-100%' }}
                    animate={{ x: '100%' }}
                    transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                    className="h-full w-1/2 bg-[#5A5A40]"
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {deleteConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[300] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-3xl p-8 max-w-sm w-full space-y-6 shadow-2xl border border-red-100">
              <div className="bg-red-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto">
                <Trash2 className="w-8 h-8 text-red-500" />
              </div>
              <div className="text-center space-y-2">
                <h3 className="text-2xl font-bold text-[#1a1a1a]">{deleteConfirm.title}</h3>
                <p className="text-[#1a1a1a]/60">{deleteConfirm.message}</p>
              </div>
              <div className="flex flex-col gap-3">
                <button 
                  onClick={deleteConfirm.onConfirm}
                  className="w-full bg-red-500 text-white py-4 rounded-2xl font-bold hover:bg-red-600 transition-all shadow-lg active:scale-95"
                >
                  Confirm Delete
                </button>
                <button 
                  onClick={() => setDeleteConfirm(null)}
                  className="w-full bg-gray-100 text-[#1a1a1a]/60 py-4 rounded-2xl font-bold hover:bg-gray-200 transition-all active:scale-95"
                >
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Layout>
  );
}
