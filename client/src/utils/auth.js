export const hasChefAccess = (user) => {
  if (!user?.chefProfile?.isVerified) return false;

  return (
    user.role === 'chef' ||
    (user.role === 'customer' && user.chefProfile.applicationStatus === 'approved')
  );
};

export const hasCustomerAccess = (user) =>
  user?.role === 'customer' || hasChefAccess(user);
