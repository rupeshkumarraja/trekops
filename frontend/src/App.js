const { createApp } = Vue;

const App = {
    components: {
        AuthComponent,
        AdminDashboard,
        StaffDashboard,
        UserDashboard
    },
    data() {
        return {
            token: localStorage.getItem("tma_token") || null,
            user: JSON.parse(localStorage.getItem("tma_user") || "null")
        };
    },
    methods: {
        handleLoginSuccess(payload) {
            this.token = payload.access_token;
            this.user = payload.user;
            localStorage.setItem("tma_token", payload.access_token);
            localStorage.setItem("tma_user", JSON.stringify(payload.user));
        },
        logout() {
            this.token = null;
            this.user = null;
            localStorage.removeItem("tma_token");
            localStorage.removeItem("tma_user");
        }
    },
    template: `
        <div>
            <nav class="navbar navbar-expand-lg navbar-dark bg-dark shadow-sm mb-4">
                <div class="container">
                    <span class="navbar-brand fw-bold">Trekking Management Application (TMA v2)</span>
                    <div v-if="user" class="d-flex align-items-center gap-3 text-white">
                        <span class="badge bg-success text-uppercase">{{ user.role }}</span>
                        <span>{{ user.name }}</span>
                        <button class="btn btn-outline-light btn-sm" @click="logout">Logout</button>
                    </div>
                </div>
            </nav>

            <div class="container pb-5">
                <auth-component v-if="!token" @login-success="handleLoginSuccess" />
                <admin-dashboard v-else-if="user.role === 'admin'" :token="token" />
                <staff-dashboard v-else-if="user.role === 'staff'" :token="token" />
                <user-dashboard v-else-if="user.role === 'user'" :token="token" :user="user" />
            </div>
        </div>
    `
};

createApp(App).mount("#app");