// Mobile Navigation Menu

const menuToggle = document.getElementById("menu-toggle");
const mainNavigation = document.getElementById("main-navigation");

if (menuToggle && mainNavigation) {

    menuToggle.addEventListener("click", function () {

        mainNavigation.classList.toggle("active");

        const isOpen = mainNavigation.classList.contains("active");

        menuToggle.setAttribute("aria-expanded", isOpen);

        menuToggle.textContent = isOpen ? "✕" : "☰";

    });

}

// Voter Login

const voterLoginForm = document.getElementById("voter-login-form");

if (voterLoginForm) {

    voterLoginForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        const voterId = document.getElementById("voter-id").value.trim().toUpperCase();
        const code = document.getElementById("voter-pin").value.trim();
        const message = document.getElementById("voter-login-message");
        const submitButton = voterLoginForm.querySelector("button[type='submit']");

        if (!/^ZCF(?:0[1-9]|[1-6][0-9]|7[01])$/.test(voterId) ||
            !/^CX\d{4}$/.test(code)) {

            message.textContent = "Please enter a valid Voter ID and verification code.";
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Verifying...";

        try {

            const response = await fetch(
                "https://bhorswdcqproyhbnfwit.supabase.co/functions/v1/voter-login",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "apikey": SUPABASE_PUBLISHABLE_KEY
                    },
                    body: JSON.stringify({
                        voter_id: voterId,
                        code: code
                    })
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "Verification failed.");
            }

            sessionStorage.setItem("voter_session", result.token);
            sessionStorage.setItem("voter_info", JSON.stringify(result.voter));

            message.textContent = "Verification successful!";

            window.location.href = "election-choice.html";

        } catch (error) {

            console.error("Login error:", error);
            message.textContent = error.message || "Unable to verify your details.";

            submitButton.disabled = false;
            submitButton.textContent = "Verify & Continue";

        }

    });

}
