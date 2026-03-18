import React, { useState, useEffect } from 'react';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { useAuthState } from 'react-firebase-hooks/auth';
import { collection, query, where, orderBy, onSnapshot, addDoc, deleteDoc, doc, updateDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import { Layout } from './components/Layout';
import { MoveCard } from './components/MoveCard';
import { InventoryItemCard } from './components/InventoryItemCard';
import { CameraCapture } from './components/CameraCapture';
import { Move, InventoryItem, ROOM_OPTIONS, SIZE_TIERS } from './types';
import { analyzeItemImage } from './services/geminiService';
import { Plus, ArrowLeft, ArrowRight, Camera, Upload, Trash2, FileText, ChevronRight, MapPin, Home, Package, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  const [user, loadingAuth] = useAuthState(auth);
  const [moves, setMoves] = useState<Move[]>([]);
  const [selectedMove, setSelectedMove] = useState<Move | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [view, setView] = useState<'dashboard' | 'move-details' | 'add-move'>('dashboard');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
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
        imageUrl: base64Image, // In a real app, upload to storage first
        isFragile: analysis.isFragile,
        aiMetadata: { confidence: analysis.confidence },
        createdAt: new Date().toISOString()
      };

      await addDoc(collection(db, `moves/${selectedMove.id}/items`), itemData);
      
      // Update move totals
      await updateDoc(doc(db, 'moves', selectedMove.id), {
        itemCount: (selectedMove.itemCount || 0) + 1,
        totalVolume: (selectedMove.totalVolume || 0) + analysis.volume
      });
      
      // Update local selected move state to reflect changes immediately
      setSelectedMove(prev => prev ? {
        ...prev,
        itemCount: (prev.itemCount || 0) + 1,
        totalVolume: (prev.totalVolume || 0) + analysis.volume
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
    if (!confirm(`Are you sure you want to delete ${item.name}?`)) return;
    
    try {
      await deleteDoc(doc(db, `moves/${selectedMove.id}/items`, item.id));
      await updateDoc(doc(db, 'moves', selectedMove.id), {
        itemCount: Math.max(0, (selectedMove.itemCount || 0) - 1),
        totalVolume: Math.max(0, (selectedMove.totalVolume || 0) - item.volume)
      });
      
      setSelectedMove(prev => prev ? {
        ...prev,
        itemCount: Math.max(0, (prev.itemCount || 0) - 1),
        totalVolume: Math.max(0, (prev.totalVolume || 0) - item.volume)
      } : null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `moves/${selectedMove.id}/items/${item.id}`);
    }
  };

  const handleDeleteMove = async (moveId: string) => {
    if (!confirm("Are you sure you want to delete this entire move? This cannot be undone.")) return;
    try {
      await deleteDoc(doc(db, 'moves', moveId));
      setView('dashboard');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `moves/${moveId}`);
    }
  };

  if (loadingAuth) return <Layout><div className="flex justify-center py-20"><Loader2 className="animate-spin w-12 h-12 text-[#5A5A40]" /></div></Layout>;

  if (!user) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center py-20 text-center space-y-8">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-2xl"
          >
            <h1 className="text-6xl font-bold tracking-tight text-[#1a1a1a] mb-6 leading-tight">
              Moving inventory made <span className="text-[#5A5A40] italic">effortless.</span>
            </h1>
            <p className="text-xl text-[#1a1a1a]/60 mb-10 leading-relaxed">
              Point your camera, snap a photo, and let our AI build your moving inventory in seconds. 
              Get instant volume estimations and verified leads for transport companies.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
              {[
                { icon: Camera, title: "Point & Shoot", desc: "AI identifies items instantly" },
                { icon: Package, title: "Auto-Inventory", desc: "Volume & size estimation" },
                { icon: FileText, title: "Get Quotes", desc: "Export professional lists" }
              ].map((feature, i) => (
                <div key={i} className="bg-white p-6 rounded-3xl border border-[#1a1a1a]/5 shadow-sm">
                  <feature.icon className="w-8 h-8 text-[#5A5A40] mb-4 mx-auto" />
                  <h3 className="font-bold mb-2">{feature.title}</h3>
                  <p className="text-sm text-[#1a1a1a]/60">{feature.desc}</p>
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
            <div className="flex justify-between items-end">
              <div>
                <h1 className="text-4xl font-bold tracking-tight">Your Moves</h1>
                <p className="text-[#1a1a1a]/40 italic">Manage your active moving projects</p>
              </div>
              <button 
                onClick={() => setView('add-move')}
                className="bg-[#5A5A40] text-white px-6 py-3 rounded-full flex items-center space-x-2 hover:bg-[#4a4a35] transition-all shadow-lg hover:scale-105 active:scale-95"
              >
                <Plus className="w-5 h-5" />
                <span>Start New Move</span>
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
                    onClick={() => { setSelectedMove(move); setView('move-details'); }} 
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

            <div className="bg-white rounded-3xl border border-[#1a1a1a]/10 p-8 shadow-xl">
              <h2 className="text-3xl font-bold mb-6">Move Profile</h2>
              <form onSubmit={handleCreateMove} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40">Origin City</label>
                  <div className="relative">
                    <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#1a1a1a]/20" />
                    <input 
                      required
                      type="text" 
                      placeholder="e.g. New York, NY"
                      className="w-full pl-12 pr-4 py-4 bg-gray-50 border border-[#1a1a1a]/5 rounded-2xl focus:ring-2 focus:ring-[#5A5A40] outline-none transition-all"
                      value={newMoveData.origin}
                      onChange={e => setNewMoveData({ ...newMoveData, origin: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40">Destination City</label>
                  <div className="relative">
                    <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#1a1a1a]/20" />
                    <input 
                      required
                      type="text" 
                      placeholder="e.g. Austin, TX"
                      className="w-full pl-12 pr-4 py-4 bg-gray-50 border border-[#1a1a1a]/5 rounded-2xl focus:ring-2 focus:ring-[#5A5A40] outline-none transition-all"
                      value={newMoveData.destination}
                      onChange={e => setNewMoveData({ ...newMoveData, destination: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40">Home Size</label>
                  <div className="relative">
                    <Home className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#1a1a1a]/20" />
                    <select 
                      className="w-full pl-12 pr-4 py-4 bg-gray-50 border border-[#1a1a1a]/5 rounded-2xl focus:ring-2 focus:ring-[#5A5A40] outline-none appearance-none transition-all"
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
                  <label className="text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40 block mb-3">Default Room Folders</label>
                  <div className="flex flex-wrap gap-2">
                    {ROOM_OPTIONS.filter(r => r !== 'Other').map(room => (
                      <span key={room} className="px-3 py-1 bg-[#5A5A40]/5 text-[#5A5A40] text-xs font-medium rounded-full border border-[#5A5A40]/10">
                        {room}
                      </span>
                    ))}
                  </div>
                  <p className="text-[10px] text-[#1a1a1a]/40 mt-2 italic">These folders will be created automatically for your inventory.</p>
                </div>

                <button 
                  type="submit"
                  className="w-full bg-[#5A5A40] text-white py-5 rounded-2xl font-bold text-lg hover:bg-[#4a4a35] transition-all shadow-lg active:scale-[0.98]"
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
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="space-y-2">
                <button 
                  onClick={() => setView('dashboard')}
                  className="flex items-center space-x-2 text-[#1a1a1a]/40 hover:text-[#1a1a1a] mb-2 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-widest">Dashboard</span>
                </button>
                <h1 className="text-4xl font-bold tracking-tight flex items-center gap-3">
                  {selectedMove.origin} <ArrowRight className="w-6 h-6 text-[#1a1a1a]/20" /> {selectedMove.destination}
                </h1>
                <div className="flex items-center space-x-4 text-sm text-[#1a1a1a]/60">
                  <span className="flex items-center gap-1"><Home className="w-4 h-4" /> {selectedMove.homeSize}</span>
                  <span className="w-1 h-1 bg-[#1a1a1a]/20 rounded-full"></span>
                  <span className="flex items-center gap-1"><Package className="w-4 h-4" /> {selectedMove.itemCount} Items</span>
                  <span className="w-1 h-1 bg-[#1a1a1a]/20 rounded-full"></span>
                  <span className="font-bold text-[#5A5A40]">{selectedMove.totalVolume.toFixed(2)} m³ Total</span>
                </div>
              </div>

              <div className="flex items-center space-x-3">
                <button 
                  onClick={() => handleDeleteMove(selectedMove.id)}
                  className="p-3 text-red-500/40 hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all"
                  title="Delete Move"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
                <button 
                  className="bg-white border border-[#1a1a1a]/10 px-6 py-3 rounded-2xl font-bold flex items-center space-x-2 hover:bg-gray-50 transition-all shadow-sm"
                >
                  <FileText className="w-5 h-5" />
                  <span>Export PDF</span>
                </button>
                <button 
                  onClick={() => setIsCameraOpen(true)}
                  className="bg-[#5A5A40] text-white px-8 py-3 rounded-2xl font-bold flex items-center space-x-2 hover:bg-[#4a4a35] transition-all shadow-lg hover:scale-105 active:scale-95"
                >
                  <Camera className="w-5 h-5" />
                  <span>Scan Item</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
              <div className="lg:col-span-1 space-y-6">
                <div className="bg-white rounded-3xl border border-[#1a1a1a]/10 p-6 shadow-sm">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-[#1a1a1a]/40 mb-4">Room Folders</h3>
                  <div className="space-y-1">
                    {ROOM_OPTIONS.map(room => (
                      <button 
                        key={room}
                        onClick={() => setSelectedRoom(room)}
                        className={`w-full text-left px-4 py-3 rounded-xl flex justify-between items-center transition-all ${
                          selectedRoom === room ? 'bg-[#5A5A40] text-white shadow-md' : 'hover:bg-[#5A5A40]/5 text-[#1a1a1a]/60'
                        }`}
                      >
                        <span className="font-medium">{room}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          selectedRoom === room ? 'bg-white/20' : 'bg-[#1a1a1a]/5'
                        }`}>
                          {items.filter(i => i.room === room).length}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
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
      </AnimatePresence>
    </Layout>
  );
}
