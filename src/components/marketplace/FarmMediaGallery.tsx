import React, { useState } from 'react';
import {
  Camera,
  Video,
  Play,
  MapPin,
  Sprout,
  Droplets,
  Sun,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';

export interface FarmCultivationStory {
  id: string;
  mediaType: 'video' | 'photo';
  title: string;
  cropName: string;
  farmerName: string;
  farmName: string;
  location: string;
  methodTag: 'ZBNF Natural' | 'Drip & Mulching' | 'Seed & Soil Care' | 'Sun-Cured Harvest';
  thumbnailUrl: string;
  duration?: string;
  cultivationWay: string;
  steps: string[];
}

const CULTIVATION_STORIES: FarmCultivationStory[] = [
  {
    id: 'story-01',
    mediaType: 'video',
    title: 'How We Grow Zero-Pesticide Heirloom Tomatoes',
    cropName: 'Heirloom Tomatoes & Red Onions',
    farmerName: 'Ramesh Patil',
    farmName: 'Godavari Bio-Dynamic Orchards',
    location: 'Dindori, Nashik, Maharashtra',
    methodTag: 'Drip & Mulching',
    thumbnailUrl: '/images/farm-cultivation-drip.jpg',
    duration: '02:45',
    cultivationWay:
      'Cultivated using precision drip irrigation paired with straw mulching and neem-leaf botanical sprays—saving 60% water while keeping soil cool and chemical-free.',
    steps: [
      'Raised nursery beds enriched with vermicompost & trichoderma.',
      'Drip lines deliver measured root-zone moisture without leaf wetness.',
      'Straw mulching suppresses weeds naturally and boosts earthworm activity.',
      'Hand-harvested at peak vine ripeness for maximum lycopene.',
    ],
  },
  {
    id: 'story-02',
    mediaType: 'video',
    title: 'Preparing Jeevamrit & ZBNF Soil Nutrition',
    cropName: 'Ragi, Foxtail Millet & Baby Spinach',
    farmerName: 'Basavaraj Gowda',
    farmName: 'Kaveri Green Springs Farm',
    location: 'Mandya, Karnataka',
    methodTag: 'ZBNF Natural',
    thumbnailUrl: '/images/agri-land-bg.jpg',
    duration: '03:18',
    cultivationWay:
      'Zero Budget Natural Farming (ZBNF): We ferment native cow dung, cow urine, jaggery, and pulse flour for 48 hours to create living microbial Jeevamrit that feeds the soil naturally.',
    steps: [
      'Zero synthetic NPK or urea—100% microbial soil enrichment.',
      'Applied every 15 days through irrigation channels (Jeevamrit).',
      'Intercropping millets with pulses fixes atmospheric nitrogen.',
      'Lab-tested for zero heavy metals and zero pesticide residue.',
    ],
  },
  {
    id: 'story-03',
    mediaType: 'photo',
    title: 'Sun-Cured Heritage Grains & Pulses',
    cropName: 'Sona Masoori Rice, Jowar & Moong Dal',
    farmerName: 'Srinivasa Rao',
    farmName: 'Krishna Delta Natural Acres',
    location: 'Tenali, Guntur, Andhra Pradesh',
    methodTag: 'Sun-Cured Harvest',
    thumbnailUrl: '/images/millet-grains.jpg',
    cultivationWay:
      'Open-air sun drying on clean woven mats and stone-mill dehusking without artificial polishing or chemical preservatives—preserving natural bran, iron, and fibre.',
    steps: [
      'Non-GMO heritage seeds saved and shared across farmer collectives.',
      'Slow sun-curing locks in natural aroma and shelf stability.',
      'Unpolished processing retains B-vitamins and dietary minerals.',
    ],
  },
  {
    id: 'story-04',
    mediaType: 'photo',
    title: 'Meet Our Certified Organic Grower Collective',
    cropName: 'Mixed Seasonal Vegetables & Fruits',
    farmerName: 'Pure Krishi Farmer Network',
    farmName: '240+ Verified Organic Acres',
    location: 'Maharashtra, Karnataka & Andhra Pradesh',
    methodTag: 'Seed & Soil Care',
    thumbnailUrl: '/images/farmer-support.jpg',
    cultivationWay:
      'Every partner farm undergoes soil-health testing, crop-rotation planning, and AI-assisted leaf inspection before harvest batches are approved for Pure Krishi customers.',
    steps: [
      'Seasonal crop rotation prevents soil exhaustion and pest buildup.',
      'Beneficial border crops (marigold & tulsi) attract pollinators.',
      'Direct farm-to-hub cold-chain dispatch within 12 hours of harvest.',
    ],
  },
];

export const FarmMediaGallery: React.FC = () => {
  const [mediaFilter, setMediaFilter] = useState<'all' | 'video' | 'photo'>('all');
  const [activeStory, setActiveStory] = useState<FarmCultivationStory | null>(null);

  const visibleStories = CULTIVATION_STORIES.filter(
    (s) => mediaFilter === 'all' || s.mediaType === mediaFilter
  );

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#104D35] via-[#176B45] to-[#1E7E4E] rounded-3xl p-6 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 bg-white/15 px-3 py-1 rounded-full text-[11px] font-bold">
            <Sprout className="w-3.5 h-3.5 text-amber-300" />
            <span>Transparent Farm-to-Fork Cultivation</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black">
            Farmer Videos &amp; Field Photos
          </h2>
          <p className="text-xs text-emerald-100 max-w-2xl">
            See exactly what our farmers are cultivating and how they grow it—from ZBNF natural inputs and drip irrigation to sun-cured harvesting.
          </p>
        </div>

        {/* Media Type Filter */}
        <div className="flex items-center gap-1.5 bg-white/15 p-1.5 rounded-2xl shrink-0">
          <button
            type="button"
            onClick={() => setMediaFilter('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              mediaFilter === 'all' ? 'bg-white text-[#104D35] shadow-xs' : 'text-white hover:bg-white/10'
            }`}
          >
            All ({CULTIVATION_STORIES.length})
          </button>
          <button
            type="button"
            onClick={() => setMediaFilter('video')}
            className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              mediaFilter === 'video' ? 'bg-white text-[#104D35] shadow-xs' : 'text-white hover:bg-white/10'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>Videos</span>
          </button>
          <button
            type="button"
            onClick={() => setMediaFilter('photo')}
            className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              mediaFilter === 'photo' ? 'bg-white text-[#104D35] shadow-xs' : 'text-white hover:bg-white/10'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Photos</span>
          </button>
        </div>
      </div>

      {/* Stories Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {visibleStories.map((story) => (
          <div
            key={story.id}
            className="bg-[#FBFDF8]/95 rounded-3xl border border-[#176B45]/15 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col"
          >
            <div
              onClick={() => setActiveStory(story)}
              className="relative h-52 bg-[#FAF8F0] overflow-hidden cursor-pointer group"
            >
              <img
                src={story.thumbnailUrl}
                alt={story.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />

              {/* Top-left media badge */}
              <div className="absolute top-3 left-3 flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 bg-[#176B45] text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow">
                  {story.mediaType === 'video' ? <Video className="w-3 h-3" /> : <Camera className="w-3 h-3" />}
                  <span>{story.mediaType === 'video' ? `Video • ${story.duration}` : 'Field Photo'}</span>
                </span>
                <span className="bg-amber-400 text-stone-900 text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow">
                  {story.methodTag}
                </span>
              </div>

              {/* Center Play Button for Videos */}
              {story.mediaType === 'video' && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-white/90 text-[#104D35] flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </div>
                </div>
              )}

              {/* Bottom caption */}
              <div className="absolute bottom-3 left-3 right-3 text-white">
                <div className="text-[11px] font-bold text-emerald-200">
                  Cultivating: {story.cropName}
                </div>
                <h3 className="text-sm sm:text-base font-extrabold leading-snug">
                  {story.title}
                </h3>
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#66736A]">
                  <span className="inline-flex items-center gap-1 font-bold text-[#104D35]">
                    <UserCheck className="w-3.5 h-3.5 text-[#176B45]" />
                    {story.farmerName} ({story.farmName})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <MapPin className="w-3 h-3 text-[#176B45]" />
                    {story.location}
                  </span>
                </div>

                <p className="text-xs text-[#17231C] leading-relaxed">
                  <strong className="text-[#104D35]">Cultivation Method: </strong>
                  {story.cultivationWay}
                </p>

                <ul className="space-y-1 pt-1">
                  {story.steps.slice(0, 3).map((step, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11px] text-[#66736A]">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#176B45] shrink-0 mt-0.5" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => setActiveStory(story)}
                className="w-full py-2 rounded-xl bg-[#F0F7F0] hover:bg-[#176B45] text-[#104D35] hover:text-white text-xs font-bold transition-colors border border-[#176B45]/15"
              >
                {story.mediaType === 'video' ? 'Watch Cultivation Walkthrough' : 'View Full Field Story'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Story / Walkthrough Modal */}
      {activeStory && (
        <Modal
          isOpen={Boolean(activeStory)}
          onClose={() => setActiveStory(null)}
          title={activeStory.title}
          subtitle={`${activeStory.farmerName} • ${activeStory.location}`}
          maxWidth="lg"
        >
          <div className="space-y-4">
            <div className="relative rounded-2xl overflow-hidden bg-black">
              <img
                src={activeStory.thumbnailUrl}
                alt={activeStory.title}
                className="w-full max-h-72 object-cover"
              />
              <button
                type="button"
                onClick={() => setActiveStory(null)}
                aria-label="Close preview"
                className="absolute top-3 right-3 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 left-3 flex items-center gap-2">
                <Badge variant="green">{activeStory.methodTag}</Badge>
                <span className="bg-black/70 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                  {activeStory.cropName}
                </span>
              </div>
            </div>

            <div className="bg-[#FAF8F0] rounded-2xl p-4 border border-[#176B45]/15 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-extrabold text-[#104D35]">
                <Droplets className="w-4 h-4 text-[#176B45]" />
                <span>How We Cultivate This</span>
              </div>
              <p className="text-[#17231C] leading-relaxed">{activeStory.cultivationWay}</p>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-extrabold text-[#104D35] flex items-center gap-1.5">
                <Sun className="w-4 h-4 text-amber-500" />
                <span>Step-by-Step Field Practices</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeStory.steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-white border border-[#176B45]/15 text-xs text-[#17231C] flex items-start gap-2"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#176B45] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
