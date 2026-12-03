const StaffDashboard = {
    props: ["token"],
    data() {
        return {
            treks: [],
            selectedTrek: null,
            participants: [],
            message: ""
        };
    },
    mounted() {
        this.fetchAssignedTreks();
    },
    methods: {
        authHeaders() {
            return { "Content-Type": "application/json", "Authorization": `Bearer ${this.token}` };
        },
        async fetchAssignedTreks() {
            const res = await fetch("/api/staff/treks", { headers: this.authHeaders() });
            if (res.ok) this.treks = await res.json();
        },
        async updateTrek(trek) {
            const res = await fetch(`/api/staff/treks/${trek.id}`, {
                method: "PUT",
                headers: this.authHeaders(),
                body: JSON.stringify({
                    available_slots: trek.available_slots,
                    status: trek.status
                })
            });
            const data = await res.json();
            this.message = data.message || data.error;
            this.fetchAssignedTreks();
        },
        async viewParticipants(trek) {
            this.selectedTrek = trek;
            const res = await fetch(`/api/staff/treks/${trek.id}/participants`, { headers: this.authHeaders() });
            if (res.ok) this.participants = await res.json();
        }
    },
    template: `
        <div>
            <h4 class="mb-3">Assigned Treks Dashboard</h4>
            <div v-if="message" class="alert alert-info">{{ message }}</div>

            <div class="table-responsive bg-white rounded shadow-sm mb-4">
                <table class="table align-middle mb-0">
                    <thead class="table-light">
                        <tr><th>Trek Name</th><th>Location</th><th>Dates</th><th>Registered</th><th>Available Slots</th><th>Status</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                        <tr v-for="t in treks" :key="t.id">
                            <td class="fw-bold">{{ t.trek_name }}</td>
                            <td>{{ t.location }}</td>
                            <td>{{ t.start_date }} to {{ t.end_date }}</td>
                            <td><span class="badge bg-primary">{{ t.registered_count }}</span></td>
                            <td style="width: 130px;">
                                <input v-model.number="t.available_slots" type="number" min="0" class="form-control form-control-sm">
                            </td>
                            <td style="width: 150px;">
                                <select v-model="t.status" class="form-select form-select-sm">
                                    <option>Open</option>
                                    <option>Closed</option>
                                    <option>Started</option>
                                    <option>Completed</option>
                                </select>
                            </td>
                            <td>
                                <button class="btn btn-sm btn-success me-1" @click="updateTrek(t)">Update</button>
                                <button class="btn btn-sm btn-outline-dark" @click="viewParticipants(t)">Participants</button>
                            </td>
                        </tr>
                        <tr v-if="treks.length === 0">
                            <td colspan="7" class="text-center text-muted py-4">No treks assigned by Admin yet.</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div v-if="selectedTrek" class="card shadow-sm">
                <div class="card-header fw-bold">Registered Participants for {{ selectedTrek.trek_name }}</div>
                <div class="card-body">
                    <table class="table table-sm mb-0">
                        <thead><tr><th>Booking ID</th><th>Trekker Name</th><th>Email</th><th>Booking Date</th><th>Status</th></tr></thead>
                        <tbody>
                            <tr v-for="p in participants" :key="p.id">
                                <td>#{{ p.id }}</td>
                                <td>{{ p.user_name }}</td>
                                <td>{{ p.user_email }}</td>
                                <td>{{ p.booking_date }}</td>
                                <td>{{ p.status }}</td>
                            </tr>
                            <tr v-if="participants.length === 0">
                                <td colspan="5" class="text-muted">No participants registered for this trek.</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `
};