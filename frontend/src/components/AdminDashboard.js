const AdminDashboard = {
    props: ["token"],

    data() {
        return {
            tab: "treks",
            stats: { total_treks: 0, total_users: 0, total_staff: 0, total_bookings: 0, popular_treks: [] },
            treks: [], users: [], staffList: [], bookings: [],
            searchQuery: "", editingTrekId: null,

            trekForm: {
                trek_name: "", location: "", difficulty: "Easy", duration: 3,
                available_slots: 15, assigned_staff_id: "", status: "Open",
                start_date: "", end_date: "", description: "", price: 5000
            },

            staffForm: { name: "", email: "", password: "", contact_details: "" },

            selectedMonth: "", exportingCsv: false, csvMessage: "",
            message: "", chartInstance: null
        };
    },

    mounted() {
        const d = new Date();
        this.selectedMonth =
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        this.loadAll();
    },

    methods: {
        headers() {
            return {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${this.token}`
            };
        },

        async loadAll() {
            await Promise.all([
                this.fetchStats(),
                this.fetchTreks(),
                this.fetchUsers(),
                this.fetchBookings()
            ]);
            this.renderChart();
        },

        async fetchStats() {
            const r = await fetch("/api/admin/stats", { headers: this.headers() });
            if (r.ok) this.stats = await r.json();
        },

        async fetchTreks() {
            const r = await fetch(
                `/api/admin/treks?q=${encodeURIComponent(this.searchQuery)}`,
                { headers: this.headers() }
            );
            if (r.ok) this.treks = await r.json();
        },

        async fetchUsers() {
            const r = await fetch(
                `/api/admin/users?q=${encodeURIComponent(this.searchQuery)}`,
                { headers: this.headers() }
            );
            if (r.ok) {
                this.users = await r.json();
                this.staffList = this.users.filter(u => u.role === "staff");
            }
        },

        async fetchBookings() {
            const r = await fetch("/api/admin/bookings", { headers: this.headers() });
            if (r.ok) this.bookings = await r.json();
        },

        async saveTrek() {
            const id = this.editingTrekId;

            const r = await fetch(
                id ? `/api/admin/treks/${id}` : "/api/admin/treks",
                {
                    method: id ? "PUT" : "POST",
                    headers: this.headers(),
                    body: JSON.stringify(this.trekForm)
                }
            );

            const d = await r.json();
            this.message = d.message || d.error;
            this.resetTrek();
            this.loadAll();
        },

        editTrek(t) {
            this.editingTrekId = t.id;
            this.trekForm = {
                ...t,
                assigned_staff_id: t.assigned_staff_id || ""
            };
        },

        resetTrek() {
            this.editingTrekId = null;
            this.trekForm = {
                trek_name: "", location: "", difficulty: "Easy", duration: 3,
                available_slots: 15, assigned_staff_id: "", status: "Open",
                start_date: "", end_date: "", description: "", price: 5000
            };
        },

        async deleteTrek(id) {
            if (!confirm("Delete this trek?")) return;

            await fetch(`/api/admin/treks/${id}`, {
                method: "DELETE",
                headers: this.headers()
            });

            this.loadAll();
        },

        async createStaff() {
            const r = await fetch("/api/admin/staff", {
                method: "POST",
                headers: this.headers(),
                body: JSON.stringify(this.staffForm)
            });

            const d = await r.json();
            this.message = d.message || d.error;

            this.staffForm = {
                name: "", email: "", password: "", contact_details: ""
            };

            this.loadAll();
        },

        async toggleUserStatus(user, status) {
            await fetch(`/api/admin/users/${user.id}/status`, {
                method: "PATCH",
                headers: this.headers(),
                body: JSON.stringify({ status })
            });

            this.fetchUsers();
        },

        async exportMonthlyCsv() {
            if (!this.selectedMonth) return;

            this.exportingCsv = true;
            this.csvMessage = "Preparing CSV...";

            try {
                const r = await fetch("/api/admin/export/monthly", {
                    method: "POST",
                    headers: this.headers(),
                    body: JSON.stringify({ month: this.selectedMonth })
                });

                const d = await r.json();

                if (!r.ok) {
                    this.csvMessage = d.error || "Export failed";
                    return;
                }

                let result;

                while (true) {
                    await new Promise(resolve => setTimeout(resolve, 1000));

                    const check = await fetch(
                        `/api/admin/export/monthly/${d.task_id}`,
                        { headers: this.headers() }
                    );

                    result = await check.json();

                    if (result.status === "failed") {
                        this.csvMessage = "CSV export failed";
                        return;
                    }

                    if (result.status === "completed") break;
                }

                const filename = result.result.filename;

                const file = await fetch(
                    `/api/admin/export/monthly/download/${encodeURIComponent(filename)}`,
                    { headers: { Authorization: `Bearer ${this.token}` } }
                );

                if (!file.ok) {
                    this.csvMessage = "CSV download failed";
                    return;
                }

                const url = URL.createObjectURL(await file.blob());
                const link = document.createElement("a");

                link.href = url;
                link.download = filename;
                link.click();

                URL.revokeObjectURL(url);

                this.csvMessage =
                    `CSV downloaded: ${result.result.records} bookings`;
            } catch (error) {
                console.error(error);
                this.csvMessage = "CSV download failed";
            } finally {
                this.exportingCsv = false;
            }
        },

        renderChart() {
            const c = document.getElementById("popularTreksChart");
            if (!c) return;

            if (this.chartInstance) this.chartInstance.destroy();

            this.chartInstance = new Chart(c, {
                type: "bar",
                data: {
                    labels: this.stats.popular_treks.map(x => x.trek_name),
                    datasets: [{
                        label: "Bookings",
                        data: this.stats.popular_treks.map(x => x.bookings)
                    }]
                }
            });
        }
    },

    template: `
    <div>

        <div v-if="message" class="alert alert-info">
            {{ message }}
            <button class="btn-close float-end" @click="message=''"></button>
        </div>

        <div class="row g-3 mb-4">
            <div class="col-md-3">
                <div class="card bg-primary text-white">
                    <div class="card-body">
                        Treks<h3>{{stats.total_treks}}</h3>
                    </div>
                </div>
            </div>

            <div class="col-md-3">
                <div class="card bg-success text-white">
                    <div class="card-body">
                        Trekkers<h3>{{stats.total_users}}</h3>
                    </div>
                </div>
            </div>

            <div class="col-md-3">
                <div class="card bg-warning">
                    <div class="card-body">
                        Staff<h3>{{stats.total_staff}}</h3>
                    </div>
                </div>
            </div>

            <div class="col-md-3">
                <div class="card bg-dark text-white">
                    <div class="card-body">
                        Bookings<h3>{{stats.total_bookings}}</h3>
                    </div>
                </div>
            </div>
        </div>

        <div class="input-group mb-3">
            <input
                v-model="searchQuery"
                @input="fetchTreks();fetchUsers()"
                class="form-control"
                placeholder="Search...">

            <button
                class="btn btn-secondary"
                @click="searchQuery='';fetchTreks();fetchUsers()">
                Clear
            </button>
        </div>

        <ul class="nav nav-pills mb-3">
            <li class="nav-item">
                <button
                    class="nav-link"
                    :class="{active:tab==='treks'}"
                    @click="tab='treks'">
                    Treks
                </button>
            </li>

            <li class="nav-item">
                <button
                    class="nav-link"
                    :class="{active:tab==='staff'}"
                    @click="tab='staff'">
                    Staff & Users
                </button>
            </li>

            <li class="nav-item">
                <button
                    class="nav-link"
                    :class="{active:tab==='bookings'}"
                    @click="tab='bookings'">
                    Bookings
                </button>
            </li>

            <li class="nav-item">
                <button
                    class="nav-link"
                    :class="{active:tab==='analytics'}"
                    @click="tab='analytics';$nextTick(()=>renderChart())">
                    Analytics
                </button>
            </li>
        </ul>

        <!-- TREKS -->
        <div v-if="tab==='treks'">

            <div class="card mb-4">
                <div class="card-header">
                    {{editingTrekId ? "Edit Trek" : "Create Trek"}}
                </div>

                <div class="card-body">
                    <form @submit.prevent="saveTrek" class="row g-2">

                        <div class="col-md-4">
                            <input
                                v-model="trekForm.trek_name"
                                class="form-control"
                                placeholder="Trek Name"
                                required>
                        </div>

                        <div class="col-md-4">
                            <input
                                v-model="trekForm.location"
                                class="form-control"
                                placeholder="Location"
                                required>
                        </div>

                        <div class="col-md-2">
                            <select
                                v-model="trekForm.difficulty"
                                class="form-select">
                                <option>Easy</option>
                                <option>Moderate</option>
                                <option>Hard</option>
                            </select>
                        </div>

                        <div class="col-md-2">
                            <input
                                v-model="trekForm.duration"
                                type="number"
                                min="1"
                                class="form-control"
                                placeholder="Days"
                                required>
                        </div>

                        <div class="col-md-2">
                            <input
                                v-model="trekForm.available_slots"
                                type="number"
                                min="0"
                                class="form-control"
                                placeholder="Slots"
                                required>
                        </div>

                        <div class="col-md-3">
                            <select
                                v-model="trekForm.assigned_staff_id"
                                class="form-select">
                                <option value="">No Staff</option>
                                <option
                                    v-for="s in staffList"
                                    :value="s.id">
                                    {{s.name}}
                                </option>
                            </select>
                        </div>

                        <div class="col-md-2">
                            <select
                                v-model="trekForm.status"
                                class="form-select">
                                <option>Pending</option>
                                <option>Approved</option>
                                <option>Open</option>
                                <option>Closed</option>
                                <option>Completed</option>
                            </select>
                        </div>

                        <div class="col-md-2">
                            <input
                                v-model="trekForm.start_date"
                                type="date"
                                class="form-control"
                                required>
                        </div>

                        <div class="col-md-2">
                            <input
                                v-model="trekForm.end_date"
                                type="date"
                                class="form-control"
                                required>
                        </div>

                        <div class="col-md-2">
                            <input
                                v-model="trekForm.price"
                                type="number"
                                min="0"
                                class="form-control"
                                placeholder="Price">
                        </div>

                        <div class="col-md-7">
                            <textarea
                                v-model="trekForm.description"
                                class="form-control"
                                placeholder="Description">
                            </textarea>
                        </div>

                        <div class="col-md-2">
                            <button class="btn btn-primary w-100">
                                {{editingTrekId ? "Update" : "Save"}}
                            </button>
                        </div>

                        <div class="col-md-2" v-if="editingTrekId">
                            <button
                                type="button"
                                class="btn btn-secondary w-100"
                                @click="resetTrek">
                                Cancel
                            </button>
                        </div>

                    </form>
                </div>
            </div>

            <table class="table table-hover bg-white">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Location</th>
                        <th>Days</th>
                        <th>Slots</th>
                        <th>Price</th>
                        <th>Staff</th>
                        <th>Status</th>
                        <th>Dates</th>
                        <th>Action</th>
                    </tr>
                </thead>

                <tbody>
                    <tr v-for="t in treks" :key="t.id">
                        <td>{{t.trek_name}}</td>
                        <td>{{t.location}}</td>
                        <td>{{t.duration}}</td>
                        <td>{{t.available_slots}}</td>
                        <td>₹{{t.price}}</td>
                        <td>{{t.assigned_staff_name || "None"}}</td>
                        <td>
                            <span class="badge bg-info">{{t.status}}</span>
                        </td>
                        <td>{{t.start_date}} - {{t.end_date}}</td>
                        <td>
                            <button
                                class="btn btn-sm btn-primary"
                                @click="editTrek(t)">
                                Edit
                            </button>

                            <button
                                class="btn btn-sm btn-danger"
                                @click="deleteTrek(t.id)">
                                Delete
                            </button>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>

        <!-- STAFF -->
        <div v-if="tab==='staff'">

            <div class="card mb-4">
                <div class="card-header">Add Staff</div>

                <div class="card-body">
                    <form @submit.prevent="createStaff" class="row g-2">

                        <div class="col-md-3">
                            <input
                                v-model="staffForm.name"
                                class="form-control"
                                placeholder="Name"
                                required>
                        </div>

                        <div class="col-md-3">
                            <input
                                v-model="staffForm.email"
                                type="email"
                                class="form-control"
                                placeholder="Email"
                                required>
                        </div>

                        <div class="col-md-2">
                            <input
                                v-model="staffForm.contact_details"
                                class="form-control"
                                placeholder="Phone"
                                required>
                        </div>

                        <div class="col-md-2">
                            <input
                                v-model="staffForm.password"
                                type="password"
                                class="form-control"
                                placeholder="Password"
                                required>
                        </div>

                        <div class="col-md-2">
                            <button class="btn btn-success w-100">
                                Add Staff
                            </button>
                        </div>

                    </form>
                </div>
            </div>

            <table class="table bg-white">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Phone</th>
                        <th>Status</th>
                        <th>Action</th>
                    </tr>
                </thead>

                <tbody>
                    <tr v-for="u in users" :key="u.id">
                        <td>{{u.id}}</td>
                        <td>{{u.name}}</td>
                        <td>{{u.email}}</td>
                        <td>{{u.role}}</td>
                        <td>{{u.contact_details}}</td>
                        <td>{{u.status}}</td>

                        <td>
                            <button
                                v-if="u.status!=='Active'"
                                class="btn btn-sm btn-success"
                                @click="toggleUserStatus(u,'Active')">
                                Activate
                            </button>

                            <button
                                v-if="u.status==='Active'"
                                class="btn btn-sm btn-warning"
                                @click="toggleUserStatus(u,'Deactivated')">
                                Deactivate
                            </button>

                            <button
                                v-if="u.status!=='Blacklisted'"
                                class="btn btn-sm btn-danger"
                                @click="toggleUserStatus(u,'Blacklisted')">
                                Blacklist
                            </button>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>

        <!-- BOOKINGS -->
        <div v-if="tab==='bookings'">

            <div class="card mb-3">
                <div class="card-body">

                    <h5>Export Booking History</h5>

                    <div class="row g-2">
                        <div class="col-md-4">
                            <input
                                v-model="selectedMonth"
                                type="month"
                                class="form-control">
                        </div>

                        <div class="col-md-3">
                            <button
                                class="btn btn-success w-100"
                                @click="exportMonthlyCsv"
                                :disabled="exportingCsv">
                                {{exportingCsv ? "Preparing..." : "Export CSV"}}
                            </button>
                        </div>
                    </div>

                    <small v-if="csvMessage">
                        {{csvMessage}}
                    </small>

                </div>
            </div>

            <table class="table bg-white">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Trekker</th>
                        <th>Trek</th>
                        <th>Location</th>
                        <th>Date</th>
                        <th>Status</th>
                    </tr>
                </thead>

                <tbody>
                    <tr v-for="b in bookings" :key="b.id">
                        <td>#{{b.id}}</td>
                        <td>{{b.user_name}}</td>
                        <td>{{b.trek_name}}</td>
                        <td>{{b.location}}</td>
                        <td>{{b.booking_date}}</td>
                        <td>{{b.status}}</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <!-- ANALYTICS -->
        <div v-show="tab==='analytics'" class="card p-4">
            <h5>Popular Treks</h5>
            <canvas id="popularTreksChart" height="100"></canvas>
        </div>

    </div>
    `
};