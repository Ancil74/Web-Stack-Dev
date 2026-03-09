app.controller('GameController', function($scope, $http) {
    // Initialize click counter
    $scope.clickCount = 0;
    
    // Initialize filter and sorting
    $scope.gameFilter = '';
    $scope.sortBy = 'price';
    $scope.sortReverse = false;
    
    // Initialize user details
    $scope.userDetails = null;
    $scope.displayError = null;
    
    // Focus/Blur states for form fields
    $scope.focusedField = null;
    
    // Initialize sign-up form
    $scope.signupForm = {
        preferences: {}
    };
    
    // Load data from JSON file
    $http.get('data.json').then(function(response) {
        $scope.games = response.data.games;
        $scope.upcomingGames = response.data.upcomingGames;
        $scope.popularGames = response.data.popularGames;
        $scope.carouselItems = response.data.carousel;
    }, function(error) {
        console.error('Error loading data:', error);
    });
    
    // Load users from server
    $scope.loadUsers = function() {
        $http.get('/users').then(function(response) {
            console.log('Users loaded successfully:', response);
            console.log('Response data:', response.data);
            $scope.allUsers = response.data.users || [];
            console.log('$scope.allUsers:', $scope.allUsers);
        }, function(error) {
            console.error('Error loading users:', error);
            console.error('Status:', error.status);
            console.error('Data:', error.data);
            $scope.allUsers = [];
        });
    };
    
    // Load users on controller initialization
    $scope.loadUsers();
    
    // Click counter functions
    $scope.incrementClick = function() {
        $scope.clickCount++;
    };
    
    $scope.resetClick = function() {
        $scope.clickCount = 0;
    };
    
    // Form submission - Save to server
    $scope.submitSignup = function() {
        // Validate age and guardian consent
        if ($scope.signupForm.age < 18 && !$scope.signupForm.guardian) {
            alert("You must be at least 18 years old to register without a guardian!");
            return;
        }
        
        // Build preferences array
        var selectedPreferences = [];
        if ($scope.signupForm.preferences) {
            if ($scope.signupForm.preferences.action) selectedPreferences.push("Action");
            if ($scope.signupForm.preferences.adventure) selectedPreferences.push("Adventure");
            if ($scope.signupForm.preferences.strategy) selectedPreferences.push("Strategy");
            if ($scope.signupForm.preferences.luck) selectedPreferences.push("Luck");
        }
        
        // Create user object
        var newUser = {
            id: Date.now(),
            email: $scope.signupForm.email,
            name: $scope.signupForm.name,
            age: parseInt($scope.signupForm.age),
            gender: $scope.signupForm.gender,
            preferences: selectedPreferences,
            comments: $scope.signupForm.comments || '',
            guardian: $scope.signupForm.guardian || false
        };
        
        // POST to server
        $http.post('/api/users', newUser).then(function(response) {
            var message = "Thanks for signing up, " + newUser.name + "!";
            if (selectedPreferences.length > 0) {
                message += " You will receive recommendations based on these preferences: " + selectedPreferences.join(", ");
            } else {
                message += " You did not select any preferences.";
            }
            
            alert(message);
            
            // Reload users list from server
            $scope.loadUsers();
            
            // Reset form
            $scope.signupForm = { preferences: {} };
        }, function(error) {
            console.error('Error registering user:', error);
            if (error.data && error.data.error) {
                alert("Error: " + error.data.error);
            } else {
                alert("Error registering user. Please try again.");
            }
        });
    };
    
    // Retrieve user details from server
    $scope.getDetails = function() {
        console.log('getDetails() called');
        console.log('detailsEmail:', $scope.detailsEmail);
        console.log('allUsers:', $scope.allUsers);
        
        if (!$scope.detailsEmail) {
            alert("Please enter an email to view details.");
            return;
        }
        
        // Search in loaded users with case-insensitive comparison
        var searchEmail = $scope.detailsEmail.toLowerCase().trim();
        var foundUser = $scope.allUsers.find(function(user) {
            return user.email.toLowerCase() === searchEmail;
        });
        
        console.log('foundUser:', foundUser);
        
        if (foundUser) {
            $scope.userDetails = foundUser;
            $scope.displayError = null;
        } else {
            $scope.userDetails = null;
            $scope.displayError = "User with email '" + $scope.detailsEmail + "' not found.";
        }
    };
    
    // Delete user from localStorage
    $scope.deleteUser = function(email) {
        if (!confirm("Are you sure?")) return;

        $http.delete('/api/users/' + encodeURIComponent(email))
            .then(function() {
                $scope.loadUsers();
                $scope.userDetails = null;
                alert("User deleted successfully!");
            }, function(error) {
                console.error('Error deleting user:', error);
                alert("Error deleting user. Please try again.");
            });
    };

    
    // Update user on server
    $scope.updateUser = function(email) {
        // PUT to server
        $http.put('/api/users/' + encodeURIComponent(email), $scope.userDetails).then(function(response) {
            // Reload users
            $scope.loadUsers();
            alert("User updated successfully!");
        }, function(error) {
            console.error('Error updating user:', error);
            alert("Error updating user. Please try again.");
        });
    };
    
    // Focus event handler with ng-focus directive
    $scope.onFieldFocus = function(fieldName) {
        $scope.focusedField = fieldName;
        console.log("Focused on: " + fieldName);
    };
    
    // Blur event handler with ng-blur directive
    $scope.onFieldBlur = function(fieldName) {
        $scope.focusedField = null;
        console.log("Blurred from: " + fieldName);
    };
    
    // Mouse events with ng-mouseover and ng-mouseleave directives
    $scope.onMouseEnter = function(item) {
        if (item) {
            item.hovered = true;
        }
    };
    
    $scope.onMouseLeave = function(item) {
        if (item) {
            item.hovered = false;
        }
    };
    
    // Sorting function
    $scope.setSortBy = function(field) {
        if ($scope.sortBy === field) {
            $scope.sortReverse = !$scope.sortReverse;
        } else {
            $scope.sortBy = field;
            $scope.sortReverse = false;
        }
    };
});
