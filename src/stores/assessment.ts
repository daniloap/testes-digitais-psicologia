import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { Participant } from '@/types';

export const useAssessmentStore = defineStore('assessment', () => {
  const participant = ref<Participant | null>(null);

  function setParticipant(data: Participant) {
    participant.value = { ...data, startTime: new Date().toISOString() };
  }

  function reset() {
    participant.value = null;
  }

  return { participant, setParticipant, reset };
});