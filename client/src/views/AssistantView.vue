<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../api/client';
import { renderMarkdown } from '../lib/markdown';
import AppIcon from '../components/AppIcon.vue';

const projects = ref<any[]>([]);
const projectId = ref<string>('');
const conversationId = ref<number | null>(null);
const messages = ref<any[]>([]);
const input = ref('');
const busy = ref(false);
const lastSources = ref<any[]>([]);
const scroller = ref<HTMLElement | null>(null);

const SUGGESTIONS = [
  'How do I find the zoning district for my lot?',
  'What do I need to submit for my 10-unit project?',
  'What happens after submission?',
  'Could the 2024 ADU reforms add units to my lot?',
  'Which funding programs fit affordable housing?',
];

const route = useRoute();

onMounted(async () => {
  projects.value = (await api.get('/projects')).projects;
  if (projects.value.length) projectId.value = String(projects.value[0].id);
  // Prefilled question handoff (e.g. from Help & FAQs)
  const q = route.query.q;
  if (typeof q === 'string' && q.trim()) send(q.trim());
});

async function send(text?: string) {
  const message = text || input.value;
  if (!message || busy.value) return;
  input.value = '';
  messages.value.push({ role: 'user', content: message });
  busy.value = true;
  await nextTick(); scroller.value?.scrollTo(0, scroller.value.scrollHeight);
  try {
    const res = await api.post('/assistant/chat', {
      message,
      project_id: projectId.value ? Number(projectId.value) : null,
      conversation_id: conversationId.value,
    });
    conversationId.value = res.conversation_id;
    messages.value.push(res.message);
    lastSources.value = res.sources;
  } catch (e: any) {
    messages.value.push({ role: 'assistant', content: `Error: ${e.message}` });
  } finally {
    busy.value = false;
    await nextTick(); scroller.value?.scrollTo(0, scroller.value.scrollHeight);
  }
}
function newConversation() { conversationId.value = null; messages.value = []; lastSources.value = []; }
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 class="page-title">AI Approval Assistant</h1>
      <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <select v-model="projectId" class="input w-full min-w-0 flex-1 sm:w-64 sm:flex-none">
          <option value="">No project context</option>
          <option v-for="p in projects" :key="p.id" :value="String(p.id)">{{ p.name }}</option>
        </select>
        <button class="btn-secondary shrink-0" @click="newConversation">New chat</button>
      </div>
    </div>

    <div ref="scroller" class="card mb-3 h-[55vh] space-y-3 overflow-y-auto sm:h-96">
      <div v-if="!messages.length" class="flex h-full flex-col items-center justify-center text-center text-sm text-slate-500">
        <span class="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><AppIcon name="chat" :size="24" /></span>
        <p class="mb-4 mt-2 max-w-sm">Ask about the approval process for your project. Answers are grounded in official sources with citations.</p>
        <div class="flex max-w-md flex-wrap justify-center gap-2">
          <button v-for="s in SUGGESTIONS" :key="s"
            class="rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-700 transition-all hover:border-brand-300 hover:bg-brand-100"
            @click="send(s)">{{ s }}</button>
        </div>
      </div>
      <div v-for="(m, i) in messages" :key="i" class="flex animate-fade-up items-end gap-2" :class="m.role === 'user' ? 'flex-row-reverse' : ''">
        <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow-soft"
          :class="m.role === 'user' ? 'bg-brand-600 text-white' : 'bg-brand-700 text-white'">
          <AppIcon :name="m.role === 'user' ? 'user' : 'sparkles'" :size="14" />
        </span>
        <div v-if="m.role === 'user'" class="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand-700 px-4 py-2.5 text-left text-sm text-white shadow-soft">{{ m.content }}</div>
        <div v-else class="max-w-[80%] space-y-0.5 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-2.5 text-left text-sm leading-relaxed text-slate-800 shadow-soft" v-html="renderMarkdown(m.content)"></div>
      </div>
      <div v-if="busy" class="flex items-end gap-2">
        <span class="flex h-7 w-7 items-center justify-center rounded-full bg-brand-700 text-white shadow-soft"><AppIcon name="sparkles" :size="14" /></span>
        <div class="flex gap-1 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 shadow-soft">
          <span class="h-1.5 w-1.5 animate-typing rounded-full bg-slate-400"></span>
          <span class="h-1.5 w-1.5 animate-typing rounded-full bg-slate-400" style="animation-delay: 0.15s"></span>
          <span class="h-1.5 w-1.5 animate-typing rounded-full bg-slate-400" style="animation-delay: 0.3s"></span>
        </div>
      </div>
    </div>

    <div v-if="lastSources.length" class="mb-3 rounded-md bg-brand-50 p-2 text-xs text-brand-800">
      <strong>Sources consulted:</strong>
      <span v-for="s in lastSources" :key="s.id">
        · <a :href="s.url" target="_blank" class="underline">{{ s.title }}</a> ({{ s.last_verified_at ? 'verified ' + s.last_verified_at.slice(0, 10) : 'not yet verified' }}) </span>
    </div>

    <form class="flex gap-2" @submit.prevent="send()">
      <input v-model="input" class="input" placeholder="Ask a question about your approval process…" :disabled="busy" />
      <button class="btn shrink-0" :disabled="busy || !input">Send</button>
    </form>
    <p class="mt-2 text-xs text-slate-500">
      Answers are informational, grounded in cited official sources, and never a substitute for confirmation from the responsible authority.
    </p>
  </div>
</template>
