import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { gearApi } from '../../services/gear.api';
import { GearForm } from '../../components/gear/GearForm';
import { Button } from '../../components/ui/Button';
import { ChevronLeft, Wrench } from 'lucide-react';
import type { GearCategory } from '@pacelog/shared';

export const CreateGearPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const categoryParam = searchParams.get('category') as GearCategory | null;
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (data: any) => {
    setIsSubmitting(true);
    try {
      await gearApi.createGear(data);
      navigate('/gear');
    } catch (error) {
      console.error('Failed to create gear', error);
      alert('Erro ao cadastrar o equipamento');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 font-sans max-w-2xl mx-auto w-full pb-10">
      <div className="flex items-center gap-3 border-b border-white/[0.06] pb-4">
        <Button variant="secondary" onClick={() => navigate('/gear')} className="px-2">
          <ChevronLeft className="w-5 h-5 text-[#94A3B8]" />
        </Button>
        <div>
          <h1 className="font-sans text-2xl font-bold text-[#F1F5F9] flex items-center gap-2">
            <Wrench className="w-6 h-6 text-[#C8FF47]" /> Cadastrar Equipamento
          </h1>
          <p className="font-mono text-xs text-[#94A3B8] mt-1 uppercase">
            Adicione tênis, luvas, kimono, rashguard ou bike
          </p>
        </div>
      </div>

      <GearForm
        initialCategory={categoryParam || undefined}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/gear')}
        isLoading={isSubmitting}
      />
    </div>
  );
};

/** Alias legado */
export const CreateShoePage = CreateGearPage;
