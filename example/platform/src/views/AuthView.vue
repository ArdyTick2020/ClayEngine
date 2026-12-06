<script setup>
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { accountStyles as as } from '../styles/account.css.js';
import { useAppStore } from '../stores/appStore.js';

const route = useRoute();
const router = useRouter();
const store = useAppStore();

const mode = ref('login');
const loading = ref(false);

const loginForm = reactive({ email: 'alice@claymart.com', password: '' });
const regForm = reactive({ name: '', email: '', phone: '', password: '' });

function goNext() {
  const redirect = String(route.query.redirect || '/');
  router.replace(redirect.startsWith('/') ? redirect : '/');
}

async function handleLogin() {
  if (!loginForm.email.trim() || !loginForm.password) {
    ElMessage.warning('请输入邮箱与密码');
    return;
  }
  loading.value = true;
  try {
    const user = await store.login(loginForm.email.trim(), loginForm.password);
    ElMessage.success(`欢迎回来，${user.name}！`);
    goNext();
  } catch (err) {
    ElMessage.error(err.message || '登录失败');
  } finally {
    loading.value = false;
  }
}

async function quickDemo(email) {
  loginForm.email = email;
  loginForm.password = '123456';
  await handleLogin();
}

async function handleRegister() {
  if (!regForm.name.trim() || !regForm.email.trim() || regForm.password.length < 6) {
    ElMessage.warning('请填写姓名、有效邮箱与至少 6 位密码');
    return;
  }
  loading.value = true;
  try {
    const user = await store.register({
      name: regForm.name.trim(),
      email: regForm.email.trim(),
      phone: regForm.phone.trim(),
      password: regForm.password,
    });
    ElMessage.success(`注册成功，欢迎加入 ClayMart，${user.name}！`);
    goNext();
  } catch (err) {
    ElMessage.error(err.message || '注册失败');
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div :class="as.authWrap">
    <div :class="as.authCard">
      <div :style="{ textAlign: 'center', marginBottom: '20px' }">
        <div :style="{ fontSize: '28px', fontWeight: 900, color: '#131921', letterSpacing: '-0.5px' }">
          Clay<span :style="{ color: '#ff9900' }">Mart</span>
        </div>
        <div :style="{ fontSize: '12px', color: '#565959', marginTop: '4px' }">
          安全模拟鉴权 · scrypt 密码哈希 + Bearer Token 持久化
        </div>
      </div>

      <el-tabs v-model="mode" stretch>
        <el-tab-pane label="账号登录" name="login">
          <el-form label-position="top" @submit.prevent="handleLogin">
            <el-form-item label="邮箱地址">
              <el-input v-model="loginForm.email" type="email" placeholder="alice@claymart.com" />
            </el-form-item>
            <el-form-item label="密码">
              <el-input
                v-model="loginForm.password"
                type="password"
                show-password
                placeholder="请输入密码（演示账号：123456）"
                @keyup.enter="handleLogin"
              />
            </el-form-item>
            <el-button type="primary" size="large" round :loading="loading" :style="{ width: '100%' }" @click="handleLogin">
              立即登录
            </el-button>
          </el-form>

          <div :class="as.demoBox">
            <div :style="{ fontWeight: 700, marginBottom: '8px', color: '#0f1111' }">一键填充演示账号：</div>
            <div :style="{ display: 'flex', gap: '8px', flexWrap: 'wrap' }">
              <el-button size="small" type="warning" plain @click="quickDemo('alice@claymart.com')">
                Alice (Prime · 含4笔订单)
              </el-button>
              <el-button size="small" plain @click="quickDemo('bob@claymart.com')">
                Bob (标准会员)
              </el-button>
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane label="注册新账户" name="register">
          <el-form label-position="top" @submit.prevent="handleRegister">
            <el-form-item label="姓名" required>
              <el-input v-model="regForm.name" placeholder="请输入您的昵称或姓名" />
            </el-form-item>
            <el-form-item label="邮箱" required>
              <el-input v-model="regForm.email" type="email" placeholder="name@example.com" />
            </el-form-item>
            <el-form-item label="手机号">
              <el-input v-model="regForm.phone" placeholder="可选" />
            </el-form-item>
            <el-form-item label="密码（至少 6 位）" required>
              <el-input v-model="regForm.password" type="password" show-password />
            </el-form-item>
            <el-button type="primary" size="large" round :loading="loading" :style="{ width: '100%' }" @click="handleRegister">
              创建账户并登录
            </el-button>
          </el-form>
        </el-tab-pane>
      </el-tabs>
    </div>
  </div>
</template>
