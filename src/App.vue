<template>
  <div class="chat-page">
    <header class="chat-header">
      <div class="brand">
        <span class="brand-logo">AI</span>
        <span class="brand-name">智能助手</span>
      </div>
    </header>

    <main ref="scrollRef" class="chat-body">
      <div v-if="messages.length === 0" class="welcome">
        <div class="welcome-logo">AI</div>
        <h1>你好，我是你的 AI 助手</h1>
        <p>有什么问题尽管问我，你可以切换“仅问答 / 联网搜索”模式，我会根据你的选择回答</p>
      </div>

      <div
        v-for="msg in messages"
        :key="msg.id"
        class="message-row"
        :class="msg.role"
      >
        <div v-if="msg.role === 'assistant'" class="avatar assistant-avatar">
          AI
        </div>
        <div v-if="msg.role === 'user'" class="bubble-wrap">
          <div class="bubble" :class="{ error: msg.error }">
            <div class="bubble-text">{{ msg.content }}</div>
          </div>
          <div class="message-actions">
            <button
              type="button"
              class="action-btn"
              title="复制"
              aria-label="复制"
              @click="copyQuestion(msg.content)"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <rect x="9" y="9" width="11" height="11" rx="2" />
                <path d="M5 15V5a2 2 0 0 1 2-2h10" />
              </svg>
            </button>
            <button
              type="button"
              class="action-btn"
              title="编辑"
              aria-label="编辑"
              @click="editQuestion(msg.content)"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M12 20h9" />
                <path
                  d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"
                />
              </svg>
            </button>
          </div>
        </div>
        <div v-else class="bubble" :class="{ error: msg.error }">
          <div class="bubble-text">{{ msg.content }}</div>
          <div v-if="msg.sources?.length" class="sources">
            <div class="sources-title">参考资料</div>
            <a
              v-for="(source, index) in msg.sources"
              :key="index"
              class="source-link"
              :href="source.url"
              target="_blank"
              rel="noopener noreferrer"
            >
              [{{ index + 1 }}] {{ source.title }}
            </a>
          </div>
          <div v-if="msg.tip" class="tip">【{{ msg.tip }}】</div>
        </div>
        <div v-if="msg.role === 'user'" class="avatar user-avatar">我</div>
      </div>

      <div v-if="loading" class="message-row assistant">
        <div class="avatar assistant-avatar">AI</div>
        <div class="bubble typing">
          <span class="dot"></span>
          <span class="dot"></span>
          <span class="dot"></span>
        </div>
      </div>
    </main>

    <footer class="chat-footer">
      <div class="input-box">
        <el-input
          ref="inputRef"
          v-model="question"
          class="chat-input"
          type="textarea"
          :autosize="{ minRows: 1, maxRows: 4 }"
          resize="none"
          placeholder="可以问我任何问题"
          :disabled="loading"
          @keydown.enter.exact.prevent="sendQuestion"
        />
        <div class="input-toolbar">
          <el-select v-model="searchType" class="mode-select" size="small">
            <el-option label="自动" value="自动" />
            <el-option label="强制搜索" value="强制搜索" />
            <el-option label="仅问答" value="仅问答" />
          </el-select>
          <el-button
            type="primary"
            class="send-btn"
            circle
            :loading="loading"
            :disabled="!question.trim()"
            title="发送"
            aria-label="发送"
            @click="sendQuestion"
          >
            <svg
              v-if="!loading"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M12 19V5" />
              <path d="M5 12l7-7 7 7" />
            </svg>
          </el-button>
        </div>
      </div>
    </footer>
  </div>
</template>

<script lang="ts" setup>
import { nextTick, ref } from 'vue'
import { request } from '@/utils/request'

interface Source {
  title: string
  url: string
}

interface Message {
  id: number
  role: 'user' | 'assistant'
  content: string
  sources?: Source[]
  error?: boolean
  tip?: string
}

interface ChatResponse {
  code: number
  data: {
    answer?: string
    msg?: string
    sources?: Source[]
    search?: string
  }
}

const messages = ref<Message[]>([])
const searchType = ref<'自动' | '强制搜索' | '仅问答'>('自动')
const question = ref('')
const loading = ref(false)
const scrollRef = ref<HTMLElement | null>(null)
const inputRef = ref<{
  focus: () => void
  textarea?: HTMLTextAreaElement
} | null>(null)
let nextId = 1

const copyQuestion = async (content: string) => {
  try {
    await navigator.clipboard.writeText(content)
    ElMessage.success('已复制')
  } catch {
    ElMessage.error('复制失败，请手动复制')
  }
}

const editQuestion = async (content: string) => {
  question.value = content
  await nextTick()
  inputRef.value?.focus()
  const textarea = inputRef.value?.textarea
  if (textarea) {
    const end = textarea.value.length
    textarea.setSelectionRange(end, end)
  }
}

const scrollToBottom = async () => {
  await nextTick()
  if (scrollRef.value) {
    scrollRef.value.scrollTop = scrollRef.value.scrollHeight
  }
}

const sendQuestion = async () => {
  const text = question.value.trim()
  if (!text || loading.value) return

  messages.value.push({ id: nextId++, role: 'user', content: text })
  question.value = ''
  loading.value = true
  await scrollToBottom()

  try {
    const { data } = await request.post<ChatResponse, ChatResponse>('/chat', {
      question: text,
      search: searchType.value,
    })
    messages.value.push({
      id: nextId++,
      role: 'assistant',
      content: data.answer || '模型没有回复',
      sources: data.sources,
      tip: data.search,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : '请求失败'
    messages.value.push({
      id: nextId++,
      role: 'assistant',
      content: `请求出错：${message}。请确认后端服务已启动（localhost:3000）`,
      error: true,
    })
  } finally {
    loading.value = false
    await scrollToBottom()
  }
}
</script>

<style scoped>
:global(html),
:global(body),
:global(#app) {
  height: 100%;
  margin: 0;
}

:global(*) {
  box-sizing: border-box;
}

.chat-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #f5f7fb;
  color: #1f2329;
}

.chat-header {
  display: flex;
  align-items: center;
  height: 56px;
  padding: 0 24px;
  background: #fff;
  border-bottom: 1px solid #e8eaed;
  flex-shrink: 0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-logo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: linear-gradient(135deg, #7e6be6, #a695f5);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}

.brand-name {
  font-size: 17px;
  font-weight: 600;
}

.chat-body {
  flex: 1;
  overflow-y: auto;
  padding: 24px 16px;
  scroll-behavior: smooth;
}

.welcome {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  text-align: center;
  color: #5c6370;
}

.welcome-logo {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin-bottom: 20px;
  border-radius: 18px;
  background: linear-gradient(135deg, #7e6be6, #a695f5);
  color: #fff;
  font-size: 24px;
  font-weight: 700;
  box-shadow: 0 8px 20px rgba(126, 107, 230, 0.25);
}

.welcome h1 {
  margin: 0 0 10px;
  font-size: 24px;
  color: #1f2329;
}

.welcome p {
  margin: 0;
  font-size: 14px;
}

.message-row {
  display: flex;
  gap: 12px;
  max-width: 860px;
  margin: 0 auto 20px;
  align-items: flex-start;
}

.message-row.user {
  justify-content: flex-end;
  margin-bottom: 42px;
}

.bubble-wrap {
  position: relative;
  display: flex;
  justify-content: flex-end;
  max-width: 75%;
}

.bubble-wrap .bubble {
  max-width: 100%;
}

.message-actions {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 2;
  display: flex;
  gap: 2px;
  padding: 2px 4px;
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  opacity: 0;
  visibility: hidden;
  transform: translateY(-4px);
  transition: opacity 0.15s ease, transform 0.15s ease, visibility 0.15s;
}

.message-row.user:hover .message-actions,
.message-actions:focus-within {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #5c6370;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.action-btn:hover {
  background: #f0f2f7;
  color: #7e6be6;
}

.action-btn svg {
  width: 16px;
  height: 16px;
}

.avatar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  font-size: 13px;
  font-weight: 600;
}

.assistant-avatar {
  background: linear-gradient(135deg, #7e6be6, #a695f5);
  color: #fff;
}

.user-avatar {
  background: #dfe3ec;
  color: #4a5262;
}

.bubble {
  max-width: 75%;
  padding: 12px 16px;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
  font-size: 15px;
  line-height: 1.7;
}

.message-row.user .bubble {
  background: #7e6be6;
  color: #fff;
  box-shadow: 0 2px 8px rgba(126, 107, 230, 0.25);
}

.message-row.assistant .bubble {
  border-top-left-radius: 4px;
}

.message-row.user .bubble {
  border-top-right-radius: 4px;
}

.bubble.error {
  background: #fff4f4;
  border: 1px solid #ffd6d6;
  color: #d93025;
}

.bubble-text {
  white-space: pre-wrap;
  word-break: break-word;
}

.sources {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #eef0f4;
}

.sources-title {
  margin-bottom: 6px;
  font-size: 12px;
  color: #8a919f;
}

.source-link {
  display: block;
  margin-bottom: 4px;
  font-size: 13px;
  color: #7e6be6;
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-link:hover {
  text-decoration: underline;
}

.tip {
  font-size: 12px;
  color: #8a919f;
}

.typing {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 16px;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #9aa4b8;
  animation: blink 1.2s infinite ease-in-out;
}

.dot:nth-child(2) {
  animation-delay: 0.2s;
}

.dot:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes blink {
  0%,
  80%,
  100% {
    opacity: 0.25;
    transform: translateY(0);
  }
  40% {
    opacity: 1;
    transform: translateY(-3px);
  }
}

.chat-footer {
  flex-shrink: 0;
  padding: 12px 16px 16px;
  background: linear-gradient(to top, #f5f7fb 70%, transparent);
}

.input-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 860px;
  margin: 0 auto;
  padding: 14px 12px 10px 16px;
  background: #fff;
  border: 1px solid #dfe3ec;
  border-radius: 20px;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.input-box:focus-within {
  border-color: #7e6be6;
  box-shadow: 0 0 0 3px rgba(126, 107, 230, 0.12);
}

.input-box :deep(.el-textarea__inner) {
  padding: 0;
  border: none;
  box-shadow: none;
  background: transparent;
  font-size: 15px;
  line-height: 1.6;
}

.input-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.mode-select {
  width: 118px;
}

.mode-select :deep(.el-select__wrapper) {
  min-height: 30px;
  padding: 4px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  box-shadow: none !important;
  font-size: 13px;
  color: #5c6370;
  transition: background 0.15s;
}

.mode-select :deep(.el-select__wrapper:hover) {
  background: #f5f6fa;
}

.mode-select :deep(.el-select__placeholder) {
  color: #5c6370;
}

.mode-select :deep(.el-select__caret) {
  color: #8a919f;
}

.send-btn {
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  margin: 0;
  padding: 0;
  border-radius: 50%;
  background: #7e6be6;
  border-color: #7e6be6;
}

.send-btn:hover {
  background: #6b59d0;
  border-color: #6b59d0;
}

.send-btn svg {
  width: 18px;
  height: 18px;
}
</style>
