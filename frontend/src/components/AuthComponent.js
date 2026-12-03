const AuthComponent = {
    emits: ["login-success"],
    data() {
        return {
            mode: "login", // login | register
            form: {
                name: "",
                email: "",
                password: "",
                contact_details: ""
            },
            error: "",
            success: ""
        };
    },
    methods: {
        async submitForm() {
            this.error = "";
            this.success = "";
            const url = this.mode === "login" ? "/api/auth/login" : "/api/auth/register";

            try {
                const res = await fetch(url, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(this.form)
                });
                const data = await res.json();
                if (!res.ok) {
                    this.error = data.error || "Authentication failed";
                    return;
                }
                if (this.mode === "register") {
                    this.success = "Registration successful! Please log in.";
                    this.mode = "login";
                    this.form.password = "";
                } else {
                    this.$emit("login-success", data);
                }
            } catch (err) {
                this.error = "Unable to connect to server.";
            }
        }
    },
    template: `
        <div class="row justify-content-center mt-5">
            <div class="col-md-5">
                <div class="card shadow-sm">
                    <div class="card-header bg-white">
                        <ul class="nav nav-tabs card-header-tabs">
                            <li class="nav-item">
                                <button class="nav-link" :class="{ active: mode === 'login' }" @click="mode = 'login'; error = ''">
                                    Login (All Roles)
                                </button>
                            </li>
                            <li class="nav-item">
                                <button class="nav-link" :class="{ active: mode === 'register' }" @click="mode = 'register'; error = ''">
                                    Trekker Registration
                                </button>
                            </li>
                        </ul>
                    </div>
                    <div class="card-body p-4">
                        <div v-if="error" class="alert alert-danger py-2">{{ error }}</div>
                        <div v-if="success" class="alert alert-success py-2">{{ success }}</div>

                        <form @submit.prevent="submitForm">
                            <div v-if="mode === 'register'" class="mb-3">
                                <label class="form-label">Full Name</label>
                                <input v-model="form.name" type="text" class="form-control" required>
                            </div>
                            <div class="mb-3">
                                <label class="form-label">Email Address</label>
                                <input v-model="form.email" type="email" class="form-control" required>
                            </div>
                            <div v-if="mode === 'register'" class="mb-3">
                                <label class="form-label">Contact Number</label>
                                <input v-model="form.contact_details" type="text" class="form-control" required>
                            </div>
                            <div class="mb-3">
                                <label class="form-label">Password</label>
                                <input v-model="form.password" type="password" class="form-control" required>
                            </div>
                            <button type="submit" class="btn btn-primary w-100">
                                {{ mode === 'login' ? 'Sign In' : 'Create Trekker Account' }}
                            </button>
                        </form>
                        <div class="mt-3 text-muted small">
                            Default Admin: <code>admin@trek.com</code> / <code>admin123</code>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `
};