const UserDashboard = {
    props: ["token", "user"],
    data() {
        return {
            tab: "explore",
            treks: [],
            bookings: [],
            filters: { q: "", difficulty: "", location: "", duration: "" },
            profile: { name: this.user.name, contact_details: this.user.contact_details || "", password: "" },
            message: "",
            exporting: false
        };
    },
    mounted() {
        this.searchTreks();
        this.fetchBookings();
    },
    methods: {
        authHeaders() {
            return { "Content-Type": "application/json", "Authorization": `Bearer ${this.token}` };
        },
        async searchTreks() {
            const params = new URLSearchParams(this.filters).toString();
            const res = await fetch(`/api/user/treks?${params}`, { headers: this.authHeaders() });
            if (res.ok) {
                const data = await res.json();
                this.treks = data.treks;
            }
        },
        async fetchBookings() {
            const res = await fetch("/api/user/bookings", { headers: this.authHeaders() });
            if (res.ok) this.bookings = await res.json();
        },
        async bookTrek(trekId) {
            const res = await fetch("/api/user/bookings", {
                method: "POST",
                headers: this.authHeaders(),
                body: JSON.stringify({ trek_id: trekId })
            });
            const data = await res.json();
            this.message = data.message || data.error;
            this.searchTreks();
            this.fetchBookings();
        },
        async cancelBooking(bookingId) {
            const res = await fetch(`/api/user/bookings/${bookingId}/cancel`, {
                method: "PATCH",
                headers: this.authHeaders()
            });
            const data = await res.json();
            this.message = data.message || data.error;
            this.searchTreks();
            this.fetchBookings();
        },
        async updateProfile() {
            const res = await fetch("/api/user/profile", {
                method: "PUT",
                headers: this.authHeaders(),
                body: JSON.stringify(this.profile)
            });
            const data = await res.json();
            this.message = data.message || data.error;
            this.profile.password = "";
        },
        async exportCSV() {
            this.exporting = true;
            this.message = "Starting background CSV export job...";
            const res = await fetch("/api/user/export-csv", {
                method: "POST",
                headers: this.authHeaders()
            });
            const { task_id } = await res.json();

            const poll = setInterval(async () => {
                const statusRes = await fetch(`/api/user/export-status/${task_id}`, { headers: this.authHeaders() });
                const statusData = await statusRes.json();
                if (statusData.status === "COMPLETED") {
                    clearInterval(poll);
                    this.exporting = false;
                    const filename = statusData.result.filename;
                    this.message = `Export complete (${statusData.result.records} records). Downloading CSV...`;

                    const fileRes = await fetch(`/api/user/downloads/${filename}`, { headers: this.authHeaders() });
                    const blob = await fileRes.blob();
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = filename;
                    a.click();
                }
            }, 1500);
        }
    },
    template: `
        <div>
            <div v-if="message" class="alert alert-info alert-dismissible fade show">
                {{ message }}
                <button type="button" class="btn-close" @click="message = ''"></button>
            </div>

            <ul class="nav nav-pills mb-4">
                <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'explore' }" @click="tab = 'explore'">Available Treks</button></li>
                <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'history' }" @click="tab = 'history'">My Bookings & History</button></li>
                <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'profile' }" @click="tab = 'profile'">Edit Profile</button></li>
            </ul>

            <!-- Tab 1: Search & Book Treks -->
            <div v-if="tab === 'explore'">
                <div class="card card-body mb-4">
                    <div class="row g-2">
                        <div class="col-md-3"><input v-model="filters.q" class="form-control" placeholder="Search trek name..."></div>
                        <div class="col-md-3"><input v-model="filters.location" class="form-control" placeholder="Filter by location..."></div>
                        <div class="col-md-2">
                            <select v-model="filters.difficulty" class="form-select">
                                <option value="">All Difficulties</option>
                                <option>Easy</option><option>Moderate</option><option>Hard</option>
                            </select>
                        </div>
                        <div class="col-md-2"><input v-model="filters.duration" type="number" min="1" class="form-control" placeholder="Max days"></div>
                        <div class="col-md-2"><button class="btn btn-primary w-100" @click="searchTreks">Filter Treks</button></div>
                    </div>
                </div>

                <div class="row g-3">
                    <div v-for="t in treks" :key="t.id" class="col-md-6">
                        <div class="card h-100 shadow-sm">
                            <div class="card-body">
                                <div class="d-flex justify-content-between align-items-start">
                                    <h5 class="card-title">{{ t.trek_name }}</h5>
                                    <span class="badge bg-success">{{ t.status }}</span>
                                </div>
                                <p class="text-muted mb-2">{{ t.location }} • {{ t.difficulty }} • {{ t.duration }} Days</p>
                                <p class="small">{{ t.description }}</p>
                                <div class="d-flex justify-content-between align-items-center mt-3">
                                    <div>
                                        <span class="fw-bold">Slots Left: {{ t.available_slots }}</span><br>
                                        <small class="text-muted">{{ t.start_date }} to {{ t.end_date }}</small>
                                    </div>
                                    <button class="btn btn-primary" :disabled="t.available_slots <= 0 || t.status !== 'Open'" @click="bookTrek(t.id)">
                                        Book Trek
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Tab 2: Booking Status & History + CSV Export -->
            <div v-if="tab === 'history'">
                <div class="d-flex justify-content-between align-items-center mb-3">
                    <h5>My Trekking History</h5>
                    <button class="btn btn-outline-success btn-sm" :disabled="exporting" @click="exportCSV">
                        {{ exporting ? 'Exporting CSV...' : 'Export History as CSV (Async)' }}
                    </button>
                </div>

                <div class="table-responsive bg-white rounded shadow-sm">
                    <table class="table mb-0">
                        <thead class="table-light">
                            <tr><th>Trek Name</th><th>Location</th><th>Dates</th><th>Trek Status</th><th>Booking Status</th><th>Action</th></tr>
                        </thead>
                        <tbody>
                            <tr v-for="b in bookings" :key="b.id">
                                <td>{{ b.trek_name }}</td>
                                <td>{{ b.location }}</td>
                                <td>{{ b.start_date }} to {{ b.end_date }}</td>
                                <td>{{ b.trek_status }}</td>
                                <td><span class="badge bg-secondary">{{ b.status }}</span></td>
                                <td>
                                    <button v-if="b.status === 'Booked'" class="btn btn-sm btn-outline-danger" @click="cancelBooking(b.id)">
                                        Cancel
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Tab 3: Edit Profile -->
            <div v-if="tab === 'profile'" class="col-md-6">
                <div class="card card-body">
                    <form @submit.prevent="updateProfile">
                        <div class="mb-3">
                            <label class="form-label">Name</label>
                            <input v-model="profile.name" class="form-control" required>
                        </div>
                        <div class="mb-3">
                            <label class="form-label">Contact Details</label>
                            <input v-model="profile.contact_details" class="form-control">
                        </div>
                        <div class="mb-3">
                            <label class="form-label">New Password (leave blank to keep current)</label>
                            <input v-model="profile.password" type="password" class="form-control">
                        </div>
                        <button class="btn btn-primary" type="submit">Update Profile</button>
                    </form>
                </div>
            </div>
        </div>
    `
};